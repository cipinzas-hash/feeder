import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = []; const log = s => { console.log(s); out.push(s); };
const limpio = (h, n = 900) => h.replace(/\s+/g, " ").slice(0, n);
try {
  await pausa(1000);
  const t = await (await fetch("https://limitlesstcg.com/tournaments/570/decklists", { headers: UA })).text();
  const i = t.indexOf('<div class="decklist-main">'), j = t.lastIndexOf('<div class="decklist', i - 1);
  log("antes de la primera lista: " + limpio(t.slice(Math.max(0, i - 1500), i), 1500));
  const marcas = [...new Set([...t.matchAll(/data-(?:place|placing|rank|standing|order)[^=]*="([^"]*)"/g)].map(m => m[0]))].slice(0, 12); log("atributos de puesto: " + marcas.join(" | "));
  log("cabeceras de lista: " + [...t.matchAll(/<div class="decklist-title[^>]*>([\s\S]{0,260}?)<\/div>/g)].slice(0, 5).map(m => limpio(m[1], 220)).join(" ## "));
  const st = await (await fetch("https://limitlesstcg.com/tournaments/570", { headers: UA })).text();
  log("posiciones en /tournaments/570: " + limpio((/<table[\s\S]{0,1800}/.exec(st) || [""])[0], 1200));
} catch (e) { log("ERROR " + e.message); }
fs.mkdirSync("docs", { recursive: true }); fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
