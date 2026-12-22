#!/usr/bin/env node
// Prueba temporal (22-dic-2026): variantes en TCGmatch y lectura de Limitless. No guarda datos.
import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "es-CL,es;q=0.9" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = ["# Prueba de fuentes", `Fecha: ${new Date().toISOString()}`, ""];
const log = s => { console.log(s); out.push(s); };
const NEXT = new RegExp('<script id="__NEXT_DATA__"[^>]*>([\\s\\S]*?)</script>');
async function pedir(url) { const r = await fetch(url, { headers: UA }); const t = await r.text(); log(`\n## ${url}\n- estado ${r.status}; ${t.length} caracteres; tipo ${r.headers.get("content-type")}`); return { r, t }; }
try {
  const ids = JSON.parse(fs.readFileSync("modules/feed/data/tcgmatch/ids.json", "utf8"));
  const lista = Object.entries(ids.items || ids).filter(([k, v]) => v && typeof v !== "object" || (v && v.id)).slice(0, 40);
  log(`ids de TCGmatch en el repo: ${lista.length} (ejemplo: ${JSON.stringify(lista.slice(0, 3))})`);
  let vistos = 0;
  for (const [pid, v] of lista) {
    const id = typeof v === "object" ? v.id : v; await pausa(2200);
    const { t } = await pedir(`https://tcgmatch.cl/producto/catalogo/${id}`);
    const m = NEXT.exec(t); if (!m) continue;
    const c = JSON.parse(m[1]).props.pageProps.catalog || JSON.parse(m[1]).props.pageProps;
    const tp = c.markets?.tcgplayer || {}, tm = c.markets?.tcgmatch || {};
    const nPrint = (tp.printings || []).length;
    log(`- pid ${pid} · ${c.name} · ${c.cardCode || ""} · tcgplayer.printings=${nPrint} ${JSON.stringify((tp.printings || []).map(p => [p.subTypeName, p.prices?.market]))} · tcgplayer.printing=${tp.printing} · tcgmatch claves=${Object.keys(tm).join(",")} · tcgmatch.prices=${JSON.stringify(tm.prices)} · printings en tcgmatch=${JSON.stringify(tm.printings || tm.byPrinting || null)}`);
    if (nPrint > 1 && ++vistos >= 4) break;
  }
} catch (e) { log(`\nERROR TCGmatch: ${e.message}`); }
try {
  const rb = await pedir("https://limitlesstcg.com/robots.txt"); log("```\n" + rb.t.split("\n").slice(0, 25).join("\n") + "\n```");
  await pausa(2500);
  const d = await pedir("https://limitlesstcg.com/decks");
  const links = [...new Set([...d.t.matchAll(/href="(\/decks\/[^"?#]+)"/g)].map(m => m[1]))];
  log(`- <title>: ${(/<title>([^<]*)/.exec(d.t) || [])[1]}; enlaces a mazos: ${links.length}; ejemplos: ${links.slice(0, 5).join(" , ")}`);
  const c = await pedir("https://limitlesstcg.com/cards?q=&sort=usage"); 
  log(`- /cards: <title> ${(/<title>([^<]*)/.exec(c.t) || [])[1]}; enlaces /cards/: ${[...c.t.matchAll(/href="(\/cards\/[^"]+)"/g)].length}`);
  if (links[0]) { await pausa(2500); const m = await pedir("https://limitlesstcg.com" + links[0]); log(`- mazo: <title> ${(/<title>([^<]*)/.exec(m.t) || [])[1]}; filas de carta: ${(m.t.match(/class="card-link"|data-card|\/cards\//g) || []).length}`); log("Fragmento:\n```\n" + (m.t.match(/<div class="decklist[\s\S]{0,900}/) || [m.t.slice(2000, 2600)])[0].replace(/\s+/g, " ") + "\n```"); }
} catch (e) { log(`\nERROR Limitless: ${e.message}`); }
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/prueba-fuentes.md", out.join("\n") + "\n");
