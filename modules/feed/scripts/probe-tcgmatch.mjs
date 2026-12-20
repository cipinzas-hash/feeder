#!/usr/bin/env node
// Prueba 2 de lectura de TCGmatch (20-dic-2026): estructura de los datos embebidos (__NEXT_DATA__) y paginación. No guarda datos.
import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "es-CL,es;q=0.9" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = ["# Prueba 2 de lectura de TCGmatch", `Fecha: ${new Date().toISOString()}`, ""];
const log = s => { console.log(s); out.push(s); };
const forma = (v, prof = 0) => v === null ? "null" : Array.isArray(v) ? `[${v.length}] ${v.length ? forma(v[0], prof + 1) : ""}` : typeof v === "object" ? (prof > 4 ? "{…}" : "{" + Object.entries(v).slice(0, 28).map(([k, x]) => `${k}: ${forma(x, prof + 1)}`).join(", ") + "}") : typeof v === "string" ? JSON.stringify(v.slice(0, 40)) : String(v);
async function datos(url) {
  const r = await fetch(url, { headers: UA }); const t = await r.text();
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(t);
  log(`\n## ${url}\n- estado ${r.status}; ${t.length} caracteres; __NEXT_DATA__: ${m ? m[1].length + " caracteres" : "no"}`);
  return { t, j: m ? JSON.parse(m[1]) : null };
}
const nombres = t => [...t.matchAll(/<h3 class="whitespace-nowrap text-xs font-bold text-black">([^<]*)<\/h3>/g)].map(m => m[1]);
try {
  const base = "https://tcgmatch.cl/cartas/pokemon/prize-pack-series-cards";
  const a = await datos(base);
  if (a.j) {
    const pp = a.j.props?.pageProps || a.j.props || {};
    log("- forma de pageProps (recortada):\n```\n" + forma(pp).slice(0, 2600) + "\n```");
    log(`- build: ${a.j.buildId}; query: ${JSON.stringify(a.j.query)}`);
  }
  log(`- cartas visibles en página 1: ${nombres(a.t).length}; primeras: ${nombres(a.t).slice(0, 6).join(" | ")}`);
  for (const u of [`${base}?page=2`, `${base}?pagina=2`, "https://tcgmatch.cl/cartas/busqueda/set=pokemon-prize-pack-series-cards&type=single&page=2"]) {
    await pausa(2500);
    try { const b = await datos(u); const n = nombres(b.t); log(`- cartas: ${n.length}; primeras: ${n.slice(0, 6).join(" | ")}; distinta de la página 1: ${n.join() !== nombres(a.t).join()}`); } catch (e) { log(`- error: ${e.message}`); }
  }
} catch (e) { log(`\nERROR: ${e.message}`); }
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/tcgmatch-prueba.md", out.join("\n") + "\n");
