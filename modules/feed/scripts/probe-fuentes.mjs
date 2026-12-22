import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u) { await pausa(2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = h => h.replace(/\s+/g, " ").slice(0, 700);
try {
  const cards = await pedir("https://limitlesstcg.com/cards");
  const sets = [...new Set([...cards.matchAll(/href="\/cards\/([A-Z0-9]{2,5})"/g)].map(m => m[1]))];
  log(`sets enlazados: ${sets.length}: ${sets.slice(0, 12).join(",")}`);
  const i = cards.indexOf("/cards/" + sets[0]); log("fragmento de la lista de sets: " + limpio(cards.slice(i - 400, i + 500)));
  const s = await pedir(`https://limitlesstcg.com/cards/${sets[0]}`);
  const f = s.indexOf("<table"); log("tabla del set: " + limpio(s.slice(f, f + 1500)));
  const tarjetas = [...s.matchAll(/href="(\/cards\/[A-Z0-9]+\/\d+[^"]*)"/g)].length; log(`enlaces a cartas: ${tarjetas}`);
  const d = await pedir("https://limitlesstcg.com/decks"); const links = [...new Set([...d.matchAll(/href="(\/decks\/[a-z0-9-]+)"/g)].map(m => m[1]))];
  log(`mazos: ${links.length}: ${links.slice(0, 6).join(" ")}`);
  const j = d.indexOf("<table"); log("tabla /decks: " + limpio(d.slice(j, j + 1300)));
  const m = await pedir("https://limitlesstcg.com" + links[0]); const k = m.indexOf("decklist"); log("mazo: " + limpio(m.slice(k - 100, k + 1500)));
  const c = (m.match(/href="\/cards\/[A-Z0-9]+\/\d+/g) || []).length; log(`enlaces a cartas en el mazo: ${c}`);
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
