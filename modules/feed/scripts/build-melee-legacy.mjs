// build-melee-legacy.mjs (#46) -- puesta al día de Melee: libera UN torneo viejo por semana, del más antiguo al más reciente.
// Entrada: data/melee-legacy-queue.json (lista ordenada, la arma una sonda + criterio revisado; no la toca este script).
// Estado:  data/melee-legacy-state.json (qué se liberó y cuándo, intentos, omitidos, clips ya resueltos).
// Salida:  data/melee-legacy.json (mismos ítems de archivo que melee.json, marcados legacy; el cliente los separa con el interruptor Reciente/Legacy).
// Reusa fetchMeleeItems de build-melee.mjs (mismo constructor de archivo: Top 8, upsets, Dr. Mario, narración), con la lista inyectada.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { fetchMeleeItems, reintentarClipsSinVideo, setBusquedaAbierta, vodClipDebug, docClipDebug } from "./build-melee.mjs";

const D = new URL("../data/", import.meta.url);
const COLA = new URL("melee-legacy-queue.json", D);
const ESTADO = new URL("melee-legacy-state.json", D);
const SALIDA = new URL("melee-legacy.json", D);
// Margen de un día: el cron corre los lunes 13:30 UTC, pero una liberación manual ("forzar") cae a cualquier hora. Con margen corto (12 h) una
// liberación hecha el martes a la madrugada hacía que el lunes siguiente faltaran minutos para cumplir los 7 días y se salteara una semana entera.
const MARGEN_CRON_MS = 24 * 3600 * 1000;
const MAX_INTENTOS = 3;                    // un torneo que falla 3 veces se omite (queda anotado) para no frenar la cola

async function leer(url, defecto) { try { return JSON.parse(await readFile(url, "utf-8")); } catch { return defecto; } }

// Función pura (probada aparte): ¿toca liberar algo y qué?
export function elegirSiguiente({ cola, estado, ahora = Date.now(), cadaDias = 7, forzar = false }) {
  const hechos = new Set([...(estado.liberados || []).map(l => l.slug), ...(estado.omitidos || []).map(o => o.slug)]);
  const pendientes = (cola.torneos || []).filter(t => !hechos.has(t.slug));
  if (!pendientes.length) return { torneo: null, motivo: "cola vacía", pendientes: 0 };
  const ultima = estado.ultimaLiberacion ? new Date(estado.ultimaLiberacion).getTime() : 0;
  if (!forzar && ahora - ultima < cadaDias * 86400000 - MARGEN_CRON_MS) {
    return { torneo: null, motivo: "todavía no toca", pendientes: pendientes.length, proxima: new Date(ultima + cadaDias * 86400000).toISOString() };
  }
  return { torneo: pendientes[0], motivo: "toca", pendientes: pendientes.length };
}

async function main() {
  const cola = await leer(COLA, { torneos: [] });
  const estado = await leer(ESTADO, { liberados: [], omitidos: [], intentos: {}, clips: {}, ultimaLiberacion: null });
  estado.liberados ||= []; estado.omitidos ||= []; estado.intentos ||= {}; estado.clips ||= {};
  const salida = await leer(SALIDA, { generatedAt: null, categories: [{ cat: "Melee", items: [] }] });
  const items = salida.categories?.[0]?.items || [];
  const clipState = new Map(Object.entries(estado.clips));
  const ahora = new Date();
  let depuracionTorneo = null;   // meleeDebug de fetchMeleeItems (por qué un torneo salió sin Top 8, sin canal, etc.)

  // LEGACY_REPROCESAR=<slug>: vuelve a armar un torneo ya liberado (para corregir un archivo o diagnosticar). Se quita de lo liberado y del archivo,
  // y como es el primero pendiente de la cola se libera de nuevo ya, sin esperar la semana ni correr la fecha de la próxima liberación.
  const reprocesar = process.env.LEGACY_REPROCESAR;
  let ultimaPrevia = null;
  if (reprocesar) {
    const t0 = (cola.torneos || []).find(t => t.slug === reprocesar);
    if (t0) {
      ultimaPrevia = estado.ultimaLiberacion;
      estado.liberados = estado.liberados.filter(l => l.slug !== reprocesar);
      for (let i = items.length - 1; i >= 0; i--) if (items[i].source === t0.name) items.splice(i, 1);
      delete estado.intentos[reprocesar];
      console.log(`Melee legacy · reprocesando "${t0.name}"`);
    } else console.error(`✗ Melee legacy · LEGACY_REPROCESAR="${reprocesar}" no está en la cola`);
  }
  const sel = elegirSiguiente({ cola, estado, ahora: ahora.getTime(), cadaDias: Number(process.env.LEGACY_CADA_DIAS || 7), forzar: process.env.LEGACY_FORZAR === "1" || !!reprocesar });
  console.log(`Melee legacy · ${sel.motivo} (pendientes: ${sel.pendientes})${sel.proxima ? ` · próxima liberación ${sel.proxima}` : ""}`);

  if (sel.torneo) {
    const t = sel.torneo;
    console.log(`Melee legacy · liberando "${t.name}" (${new Date(t.startAt * 1000).toISOString().slice(0, 10)})`);
    const r = await fetchMeleeItems(new Map(), [], [], clipState, { torneos: [{ bracketUrl: t.bracketUrl, name: t.name }], permitirSinCanal: true, busquedaAbierta: true });
    depuracionTorneo = r.meleeDebug || null;
    const item = (r.archiveItems || [])[0];
    if (item) {
      item.legacy = true;
      item.liberadoAt = ahora.toISOString();
      item.pubDate = new Date(t.startAt * 1000).toISOString();   // fecha real del torneo, no la de liberación
      items.unshift(item);
      for (const [g, v] of r.newClipState || []) clipState.set(g, v);
      estado.liberados.push({ slug: t.slug, name: t.name, liberadoAt: ahora.toISOString() });
      estado.ultimaLiberacion = reprocesar ? (ultimaPrevia || ahora.toISOString()) : ahora.toISOString();
    } else {
      estado.intentos[t.slug] = (estado.intentos[t.slug] || 0) + 1;
      console.error(`✗ Melee legacy · "${t.name}" no produjo archivo (intento ${estado.intentos[t.slug]}/${MAX_INTENTOS})`);
      if (estado.intentos[t.slug] >= MAX_INTENTOS) estado.omitidos.push({ slug: t.slug, name: t.name, motivo: "sin archivo tras 3 intentos", en: ahora.toISOString() });
    }
  }

  setBusquedaAbierta(true);   // los reintentos también buscan en todo YouTube (con la guarda del título)
  // Los VODs de rondas tempranas pueden aparecer después: mismo reintento acotado que usa melee.json.
  await reintentarClipsSinVideo(items.filter(i => i.esArchivo), clipState);

  estado.clips = Object.fromEntries(clipState);
  const total = (cola.torneos || []).length;
  salida.generatedAt = ahora.toISOString();
  salida.categories = [{ cat: "Melee", items }];
  salida.depuracion = { corrida: ahora.toISOString(), meleeDebug: depuracionTorneo, vodClipDebug, docClipDebug };   // solo la última corrida: para saber por qué un torneo salió sin clips
  salida.cola = { total, liberados: estado.liberados.length, omitidos: estado.omitidos.length, restantes: Math.max(0, total - estado.liberados.length - estado.omitidos.length) };
  await mkdir(D, { recursive: true });
  await writeFile(SALIDA, JSON.stringify(salida, null, 1));
  await writeFile(ESTADO, JSON.stringify(estado, null, 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
