#!/usr/bin/env node
// Prueba de lectura de TCGmatch (20-dic-2026): ¿se puede leer?, ¿qué trae la página?, ¿hay una API que use el propio sitio? No guarda datos.
import fs from "node:fs";
const UA = { "User-Agent": "angst-feeder-probe/1.0 (prueba de lectura para uso personal)", "Accept-Language": "es-CL,es;q=0.9" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const out = ["# Prueba de lectura de TCGmatch", `Fecha: ${new Date().toISOString()}`, ""];
const log = s => { console.log(s); out.push(s); };
async function pedir(url) {
  const r = await fetch(url, { headers: UA, redirect: "follow" });
  const texto = await r.text();
  log(`\n## ${url}\n- estado ${r.status}; ${texto.length} caracteres; servidor: ${r.headers.get("server")}; cf-ray: ${r.headers.get("cf-ray") ? "sí" : "no"}; tipo: ${r.headers.get("content-type")}`);
  return { r, texto };
}
try {
  const rb = await pedir("https://tcgmatch.cl/robots.txt");
  log("```\n" + rb.texto.split("\n").slice(0, 40).join("\n") + "\n```");
  await pausa(2500);
  for (const url of ["https://tcgmatch.cl/cartas/pokemon/pokemon-go", "https://tcgmatch.cl/cartas/pokemon/prize-pack-series-cards"]) {
    const { r, texto } = await pedir(url);
    const marcas = (texto.match(/Market:/g) || []).length, desde = (texto.match(/desde/g) || []).length;
    log(`- apariciones de «Market:» ${marcas}; de «desde» ${desde}; JSON-LD: ${/application\/ld\+json/.test(texto)}; __NEXT_DATA__: ${/__NEXT_DATA__/.test(texto)}; <title>: ${(/<title>([^<]*)/.exec(texto) || [])[1]}`);
    const i = texto.indexOf("Market:");
    if (i > 0) log("Fragmento alrededor del primer «Market:»:\n```\n" + texto.slice(Math.max(0, i - 700), i + 300).replace(/\s+/g, " ") + "\n```");
    const apis = [...new Set([...texto.matchAll(/https?:\/\/[^"'\s<>\\]*(?:api|graphql|backend|trpc)[^"'\s<>\\]*/gi)].map(m => m[0]))].slice(0, 10);
    log(`- direcciones tipo API en el HTML: ${apis.length ? apis.join(" , ") : "ninguna"}`);
    const enlaces = [...new Set([...texto.matchAll(/href="(\/(?:carta|cartas|producto)[^"]*)"/g)].map(m => m[1]))].slice(0, 8);
    log(`- ejemplos de enlaces: ${enlaces.join(" , ")}`);
    const next = [...texto.matchAll(/(?:page|pagina)=\d+/g)].length;
    log(`- referencias a paginación: ${next}`);
    await pausa(2500);
  }
} catch (e) { log(`\nERROR: ${e.message}`); }
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/tcgmatch-prueba.md", out.join("\n") + "\n");
