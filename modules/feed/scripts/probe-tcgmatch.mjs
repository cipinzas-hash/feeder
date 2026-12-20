#!/usr/bin/env node
// Prueba 5 de lectura de TCGmatch (20-dic-2026): ¿qué sets de Misceláneos existen allá y cómo son sus ids de catálogo? No guarda datos.
import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "es-CL,es;q=0.9" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = ["# Prueba 5 de lectura de TCGmatch (sets de Misceláneos)", `Fecha: ${new Date().toISOString()}`, ""];
const log = s => { console.log(s); out.push(s); };
const NEXT = new RegExp('<script id="__NEXT_DATA__"[^>]*>([\\s\\S]*?)</script>');
const norm = s => String(s).toLowerCase().replace(/&/g, " and ").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
async function pedir(url) { const r = await fetch(url, { headers: UA }); return { r, t: await r.text() }; }
try {
  const misc = JSON.parse(fs.readFileSync("modules/feed/data/pokemon-variantes/miscelaneos.json", "utf8")).grupos;
  const sm = await pedir("https://tcgmatch.cl/sitemap-sets.xml");
  const slugs = new Set([...sm.t.matchAll(/<loc>https:\/\/tcgmatch\.cl\/cartas\/pokemon\/([^<]+)<\/loc>/g)].map(m => m[1]));
  log(`Sets Pokémon en el sitemap de TCGmatch: ${slugs.size}`);
  const filas = []; let sin = [];
  for (const g of misc) {
    const slug = [...slugs].find(s => s === norm(g.nombre)) || [...slugs].find(s => s.replace(/-/g, "") === norm(g.nombre).replace(/-/g, ""));
    if (!slug) { sin.push(`${g.nombre} (${g.cartas.length})`); continue; }
    await pausa(2200);
    const { r, t } = await pedir(`https://tcgmatch.cl/cartas/pokemon/${slug}`);
    const m = NEXT.exec(t); if (!m) { filas.push(`${g.nombre}: sin datos (${r.status})`); continue; }
    const pp = JSON.parse(m[1]).props.pageProps, s = pp.singles || {}, ids = (s.items || []).map(x => x.id).sort((a, b) => a - b);
    const sel = (pp.sealed?.items || []).map(x => x.id).sort((a, b) => a - b);
    filas.push(`${g.nombre} → ${slug}: nuestras ${g.cartas.length} | TCGmatch singles ${s.total} (con stock ${s.inStock}) sellado ${pp.sealed?.total}; ids singles embebidos ${ids.length ? ids[0] + "…" + ids[ids.length - 1] : "-"} (${ids.length}); ids sellado ${sel.slice(0, 3).join(",")}`);
  }
  log("\n## Sets encontrados\n" + filas.join("\n"));
  log("\n## Sin set equivalente en TCGmatch (por nombre)\n" + (sin.join(" | ") || "ninguno"));
} catch (e) { log(`\nERROR: ${e.message}`); }
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/tcgmatch-prueba.md", out.join("\n") + "\n");
