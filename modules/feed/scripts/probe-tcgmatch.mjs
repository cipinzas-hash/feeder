#!/usr/bin/env node
// Prueba 4 de lectura de TCGmatch (20-dic-2026): sitemap y páginas de producto. No guarda datos.
import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "es-CL,es;q=0.9" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = ["# Prueba 4 de lectura de TCGmatch (sitemap y productos)", `Fecha: ${new Date().toISOString()}`, ""];
const log = s => { console.log(s); out.push(s); };
const forma = (v, prof = 0) => v === null ? "null" : Array.isArray(v) ? `[${v.length}] ${v.length ? forma(v[0], prof + 1) : ""}` : typeof v === "object" ? (prof > 5 ? "{…}" : "{" + Object.entries(v).slice(0, 30).map(([k, x]) => `${k}: ${forma(x, prof + 1)}`).join(", ") + "}") : typeof v === "string" ? JSON.stringify(v.slice(0, 90)) : String(v);
async function pedir(url) { const r = await fetch(url, { headers: UA }); const t = await r.text(); log(`\n## ${url}\n- estado ${r.status}; ${t.length} caracteres; tipo ${r.headers.get("content-type")}`); return { r, t }; }
const NEXT = new RegExp('<script id="__NEXT_DATA__"[^>]*>([\\s\\S]*?)</script>');
const LD = new RegExp('<script type="application/ld\\+json">([\\s\\S]*?)</script>', "g");
try {
  const s = await pedir("https://tcgmatch.cl/sitemap.xml");
  const locs = [...s.t.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  log(`- entradas <loc>: ${locs.length}; ejemplos: ${locs.slice(0, 8).join(" , ")}`);
  const subs = locs.filter(u => /sitemap/i.test(u) && u !== "https://tcgmatch.cl/sitemap.xml").slice(0, 12);
  for (const u of subs) {
    await pausa(2000);
    const x = await pedir(u); const l = [...x.t.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    const patrones = {}; for (const e of l) { const k = e.replace(/https?:\/\/[^/]+/, "").replace(/[0-9a-f]{24}|\d+/g, "#").replace(/\/[^/]*$/, "/…"); patrones[k] = (patrones[k] || 0) + 1; }
    log(`- <loc>: ${l.length}; patrones: ${JSON.stringify(patrones).slice(0, 400)}; ejemplos: ${l.slice(0, 3).join(" , ")} … ${l.slice(-1)}`);
  }
  log(`- en el sitemap principal, enlaces a producto/catalogo: ${locs.filter(u => /\/producto\/catalogo\//.test(u)).length}`);
  for (const id of [33676, 33535, 267809]) {
    await pausa(2500);
    const p = await pedir(`https://tcgmatch.cl/producto/catalogo/${id}`);
    const m = NEXT.exec(p.t);
    const ld = [...p.t.matchAll(LD)].map(x => x[1].slice(0, 700));
    log(`- JSON-LD: ${ld.join(" || ")}`);
    if (m) log("- __NEXT_DATA__ forma:\n```\n" + forma(JSON.parse(m[1]).props?.pageProps).slice(0, 2200) + "\n```");
  }
} catch (e) { log(`\nERROR: ${e.message}`); }
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/tcgmatch-prueba.md", out.join("\n") + "\n");
