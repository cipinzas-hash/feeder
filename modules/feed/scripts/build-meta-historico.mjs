#!/usr/bin/env node
// Memoria del meta (Price Watch, 25-dic-2026): qué cartas fueron meta en cada temporada, según las listas de los torneos grandes de Limitless.
// Lee Regionals, Internacionales, Worlds y Special Events (Standard) de las temporadas indicadas; guarda un resumen por torneo (cartas → listas que la juegan)
// y la letra de regulación de cada set (pokemontcg.io) para saber qué rotó. Incremental: no vuelve a leer torneos ya guardados.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIR = process.env.META_OUT_DIR || path.join(RAIZ, "modules", "feed", "data", "meta");
const TEMPORADAS = (process.env.META_TEMPORADAS || "2324,2425,2526,2627").split(","), TIPOS = (process.env.META_TIPOS || "regional,international,worlds,special").split(",");
const MAX_TORNEOS = Number(process.env.META_MAX_TORNEOS || 200);
const UA = { "User-Agent": "angst-feeder-bot/1.0 (memoria del meta para uso personal; pausas de 2 s)", "Accept-Language": "en" };
const pausa = ms => new Promise(r => setTimeout(r, ms));
const decodificar = s => String(s).replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&eacute;/g, "é");
async function bajar(url, json = false, reint = 1) {
  for (let i = 0; i < reint; i++) {
    await pausa(json ? 700 : 2200);
    try { const r = await fetch(url, { headers: UA }); if (r.ok) return json ? r.json() : r.text(); if (i === reint - 1) throw new Error(`${url} → ${r.status}`); } catch (e) { if (i === reint - 1) throw e; }
    await pausa(3000);
  }
}
fs.mkdirSync(path.join(DIR, "torneos"), { recursive: true });

// 1) Torneos de cada temporada y tipo
const lista = new Map();   // id → { id, nombre, fecha, tipo, temporada }
for (const t of TEMPORADAS) for (const tipo of TIPOS) {
  const h = await bajar(`https://limitlesstcg.com/tournaments?time=${t}&type=${tipo}&format=standard`);
  let n = 0;
  for (const m of h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const fila = m[1], id = /href="\/tournaments\/(\d+)"/.exec(fila)?.[1]; if (!id || lista.has(id)) continue;
    const fecha = /data-date="([^"]+)"/.exec(m[0])?.[1] || /(\d{4}-\d{2}-\d{2})/.exec(fila)?.[1] || null;
    const nombre = decodificar((/data-name="([^"]+)"/.exec(m[0])?.[1] || />([^<>]{4,80})<\/a>/.exec(fila)?.[1] || "").trim());
    lista.set(id, { id, nombre, fecha, tipo, temporada: t }); n++;
  }
  console.log(`Temporada ${t} · ${tipo}: ${n} torneos`);
}
const sinFecha = [...lista.values()].filter(x => !x.fecha).length;
console.log(`Torneos totales: ${lista.size}; sin fecha en el listado: ${sinFecha}`);
if (sinFecha) console.log("Fila de ejemplo sin fecha: " + JSON.stringify([...lista.values()].find(x => !x.fecha)));

// 2) Cada torneo: resumen de cartas (una pasada, incremental)
let leidos = 0, saltados = 0;
for (const t of [...lista.values()].sort((a, b) => b.id - a.id)) {
  const archivo = path.join(DIR, "torneos", `${t.id}.json`);
  if (fs.existsSync(archivo) && (JSON.parse(fs.readFileSync(archivo, "utf8")).version || 1) >= 2) { saltados++; continue; }   // versión 2 = con puestos y arquetipos
  if (leidos >= MAX_TORNEOS) break;
  try {
    // Puestos y arquetipos: la página del torneo lista a cada jugador (puesto, mazo, enlace a su lista); las listas vienen en el mismo orden
    const pos = await bajar(`https://limitlesstcg.com/tournaments/${t.id}`);
    const filas = [...pos.matchAll(/<tr data-rank="(\d+)"[^>]*data-deck="([^"]*)"[^>]*>([\s\S]*?)<\/tr>/g)].map(m => ({ rank: Number(m[1]), deck: decodificar(m[2]) || "?", lista: /\/decks\/list\/\d+/.test(m[3]) })).filter(f => f.lista);
    const h = await bajar(`https://limitlesstcg.com/tournaments/${t.id}/decklists`), partes = h.split('<div class="decklist-main">').slice(1);
    const alineado = filas.length === partes.length; if (!alineado) console.log(`Torneo ${t.id}: ${partes.length} listas pero ${filas.length} filas con lista en los puestos; se guardan sin puestos`);
    const cartas = {}, arquetipos = {}; let listas = 0, conPid = 0;
    for (const [i, parte] of partes.entries()) {
      const vistas = new Set(); listas++;
      const rank = alineado ? filas[i].rank : null, deck = alineado ? filas[i].deck : null;
      if (deck) { const a = arquetipos[deck] ||= [0, 0, 0]; a[0]++; if (rank <= 8) a[1]++; if (rank <= 32) a[2]++; }
      for (const m of parte.matchAll(/<div class="decklist-card"[^>]*data-set="([^"]+)"[^>]*data-number="([^"]+)"[^>]*data-name="([^"]*)"[\s\S]*?<span class="card-count">(\d+)<\/span>/g)) {
        const k = `${m[1]}|${m[2]}`; if (vistas.has(k)) { cartas[k][1] += Number(m[4]); continue; } vistas.add(k);
        const c = cartas[k] ||= [0, 0, decodificar(m[3]), null, 0, 0, {}]; c[0]++; c[1] += Number(m[4]);
        if (rank != null) { if (rank <= 8) c[4]++; if (rank <= 32) c[5]++; if (deck) c[6][deck] = (c[6][deck] || 0) + 1; }
      }
      for (const m of parte.matchAll(/data-set="([^"]+)" data-number="([^"]+)"[\s\S]*?product%2F(\d+)%2F/g)) { const c = cartas[`${m[1]}|${m[2]}`]; if (c && !c[3]) { c[3] = Number(m[3]); conPid++; } }
    }
    if (listas < 8) { console.log(`Torneo ${t.id} (${t.nombre}): solo ${listas} listas; se omite`); continue; }
    fs.writeFileSync(archivo, JSON.stringify({ ...t, version: 2, listas, arquetipos, cartas }));
    leidos++; console.log(`Torneo ${t.id} · ${t.fecha || "sin fecha"} · ${t.tipo} · ${t.nombre}: ${listas} listas, ${Object.keys(cartas).length} cartas distintas, ${conPid} con producto`);
  } catch (e) { console.log(`Torneo ${t.id}: ${e.message}`); }
}
console.log(`Torneos leídos hoy: ${leidos}; ya guardados: ${saltados}`);

// 3) Letra de regulación de cada set que aparece en las listas (pokemontcg.io, con reintentos; se guarda para siempre)
const ARCH_M = path.join(DIR, "marcas.json"), marcas = fs.existsSync(ARCH_M) ? JSON.parse(fs.readFileSync(ARCH_M, "utf8")) : {};
const codigos = new Set();
for (const f of fs.readdirSync(path.join(DIR, "torneos"))) for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(DIR, "torneos", f), "utf8")).cartas)) codigos.add(k.split("|")[0]);
const faltan = [...codigos].filter(c => !marcas[c]);
if (faltan.length) {
  let sets = []; try { sets = (await bajar("https://api.pokemontcg.io/v2/sets?select=id,ptcgoCode,name,releaseDate&pageSize=250", true, 8)).data; } catch (e) { console.log(`Lista de sets de pokemontcg.io no disponible hoy (${e.message}); las letras se completan en la próxima corrida`); }
  const porCodigo = new Map(sets.filter(s => s.ptcgoCode).map(s => [s.ptcgoCode, s]));
  for (const c of (sets.length ? faltan : [])) {
    const s = porCodigo.get(c); if (!s) { console.log(`Set ${c}: sin equivalente en pokemontcg.io`); continue; }
    try { const r = await bajar(`https://api.pokemontcg.io/v2/cards?q=set.id:${s.id}&pageSize=1&select=id,regulationMark`, true, 8); const m = r.data?.[0]?.regulationMark; if (m) marcas[c] = { marca: m, set: s.name, lanzamiento: s.releaseDate }; else console.log(`Set ${c}: sin letra`); } catch (e) { console.log(`Set ${c}: ${e.message}`); }
  }
  fs.writeFileSync(ARCH_M, JSON.stringify(marcas, null, 1));
}
console.log(`Letras de regulación: ${Object.keys(marcas).length} sets de ${codigos.size}. ${Object.entries(marcas).slice(0, 12).map(([c, v]) => `${c}=${v.marca}`).join(" ")}`);
