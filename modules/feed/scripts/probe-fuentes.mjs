import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u, json) { await pausa(json ? 500 : 2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = (h, n = 900) => h.replace(/\s+/g, " ").slice(0, n);
try {
  const t = await pedir("https://limitlesstcg.com/tournaments/570/decklists");
  const j = t.indexOf('class="decklist-cards"'); const k = j > 0 ? j : t.indexOf("decklist-card");
  log("zona de cartas: " + limpio(t.slice(k - 100, k + 1800), 1900));
  const metaT = t.match(/<title>([^<]*)/); log("título: " + (metaT ? metaT[1] : ""));
  for (const q of ["https://api.pokemontcg.io/v2/cards?q=set.id:sv6&pageSize=1&select=id,regulationMark", "https://api.pokemontcg.io/v2/cards?q=set.ptcgoCode:TWM&pageSize=1&select=id,regulationMark,name", "https://api.pokemontcg.io/v2/cards/sv6-128"]) { for (let i = 0; i < 3; i++) { const r = await pedir(q, true); log("→ " + limpio(r, 260)); if (r.includes("regulationMark")) break; await pausa(3000); } }
  const lt = await pedir("https://limitlesstcg.com/tournaments?time=2526&type=special&format=standard"); log("special 2526: torneos " + [...new Set([...lt.matchAll(/href="(\/tournaments\/\d+)"/g)].map(m => m[1]))].length);
  const lw = await pedir("https://limitlesstcg.com/tournaments?time=2526&type=worlds&format=standard"); log("worlds 2526: torneos " + [...new Set([...lw.matchAll(/href="(\/tournaments\/\d+)"/g)].map(m => m[1]))].length);
  const li = await pedir("https://limitlesstcg.com/tournaments?time=2526&type=international&format=standard"); log("international 2526: torneos " + [...new Set([...li.matchAll(/href="(\/tournaments\/\d+)"/g)].map(m => m[1]))].length);
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
