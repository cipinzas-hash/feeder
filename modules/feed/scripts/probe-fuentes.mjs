import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u, json) { await pausa(json ? 500 : 2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = (h, n = 900) => h.replace(/\s+/g, " ").slice(0, n);
try {
  const l = await pedir("https://limitlesstcg.com/decks/list/31689");
  const i = l.indexOf("decklist"); log("lista individual: " + limpio(l.slice(Math.max(0, i - 200), i + 2200), 2200));
  const t = await pedir("https://limitlesstcg.com/tournaments/570/decklists");
  const bloques = t.split(/<div class="decklist/).length - 1; log(`bloques decklist en la página del torneo: ${bloques}`);
  const j = t.indexOf('<div class="decklist'); log("primer bloque: " + limpio(t.slice(j, j + 2500), 2500));
  const sets = await pedir("https://api.pokemontcg.io/v2/sets?select=id,ptcgoCode,name,releaseDate&orderBy=-releaseDate&pageSize=12", true); log("sets: " + limpio(sets, 700));
  const c = await pedir("https://api.pokemontcg.io/v2/cards?q=set.id:sv6&pageSize=2&select=id,name,regulationMark,set", true); log("cartas sv6: " + limpio(c, 500));
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
