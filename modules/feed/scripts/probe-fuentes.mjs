import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
async function pedir(u) { await pausa(2200); const r = await fetch(u, { headers: UA }); const t = await r.text(); log(`\n## ${u} → ${r.status}, ${t.length} car.`); return t; }
const limpio = (h, n = 900) => h.replace(/\s+/g, " ").slice(0, n);
try {
  for (const t of ["2526", "2425", "2324"]) {
    const h = await pedir(`https://limitlesstcg.com/decks?time=${t}`);
    const filas = [...h.matchAll(/<a href="\/decks\/(\d+)">([^<]*)(?:<span[^>]*>([^<]*)<\/span>)?[\s\S]*?<td>(\d+)<\/td>\s*<td>([\d.]+)%<\/td>/g)].map(m => `${m[2].trim()} ${(m[3]||"").trim()} ${m[5]}%`);
    log(`temporada ${t}: ${filas.length} mazos; primeros: ${filas.slice(0, 8).join(" | ")}`);
  }
  for (const u of ["/decks/255?time=2425", "/decks/255", "/decks/255?time=2324"]) {
    const h = await pedir("https://limitlesstcg.com" + u);
    const core = [...h.matchAll(/<div class="core-card">[\s\S]*?href="\/cards\/([A-Z0-9]+)\/(\d+)[^"]*"[\s\S]*?data-tooltip="([\d.]+)% of decklist include (\d+) of this card"/g)].map(m => `${m[1]} ${m[2]} ${m[3]}% x${m[4]}`);
    log(`${u}: <title> ${(/<title>([^<]*)/.exec(h) || [])[1]}; ${core.length} cartas core: ${core.slice(0, 10).join(", ")}`);
  }
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
