// build-melee-legacy.mjs (#46) -- puesta al día de Melee: libera UN torneo viejo por semana, del más antiguo al más reciente.
// Entrada: data/melee-legacy-queue.json (lista ordenada, la arma una sonda + criterio revisado; no la toca este script).
// Estado:  data/melee-legacy-state.json (qué se liberó y cuándo, intentos, omitidos, clips ya resueltos, torneos con clips pendientes).
// Salida:  data/melee-legacy.json (mismos ítems de archivo que melee.json, marcados legacy; el cliente los separa con el interruptor Reciente/Legacy).
// Reusa fetchMeleeItems de build-melee.mjs (mismo constructor de archivo: Top 8, upsets, Dr. Mario, narración), con la lista inyectada.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { fetchMeleeItems, reintentarClipsSinVideo, setBusquedaAbierta, setLimiteBusquedas, vodClipDebug, docClipDebug } from "./build-melee.mjs";

const D = new URL("../data/", import.meta.url);
const COLA = new URL("melee-legacy-queue.json", D);
const ESTADO = new URL("melee-legacy-state.json", D);
const SALIDA = new URL("melee-legacy.json", D);
// Margen de un día: el cron corre los lunes 13:30 UTC, pero una liberación manual ("forzar") cae a cualquier hora. Con margen corto (12 h) una
// liberación hecha el martes a la madrugada hacía que el lunes siguiente faltaran minutos para cumplir los 7 días y se salteara una semana entera.
const MARGEN_CRON_MS = 24 * 3600 * 1000;
const MAX_INTENTOS = 3;                    // un torneo que falla 3 veces se omite (queda anotado) para no frenar la cola
const REINTENTO_CLIPS_CADA_MS = 20 * 3600 * 1000;
const REINTENTO_CLIPS_MAX = 4;             // veces que se vuelve a buscar los clips que faltan de un torneo ya liberado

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

// ¿Quedaron sets del Top 8 sin video? (meleeDebug de fetchMeleeItems trae top8Candidatos y top8ClipsEncontrados)
export function top8Incompleto(meleeDebug) {
  const d = (meleeDebug || []).find(x => x.top8Candidatos !== undefined);
  return !!d && d.top8ClipsEncontrados < d.top8Candidatos;
}

async function main() {
  const cola = await leer(COLA, { torneos: [] });
  const estado = await leer(ESTADO, { liberados: [], omitidos: [], intentos: {}, clips: {}, ultimaLiberacion: null, pendientesClips: {} });
  estado.liberados ||= []; estado.omitidos ||= []; estado.intentos ||= {}; estado.clips ||= {}; estado.pendientesClips ||= {};
  const salida = await leer(SALIDA, { generatedAt: null, categories: [{ cat: "Melee", items: [] }] });
  const items = salida.categories?.[0]?.items || [];
  const clipState = new Map(Object.entries(estado.clips));
  const ahora = new Date();
  setLimiteBusquedas(Number(process.env.LEGACY_MAX_BUSQUEDAS || 30));   // 30 búsquedas = 3.000 de las 10.000 unidades diarias de YouTube por corrida (Top 8 y upsets más grandes primero)
  setBusquedaAbierta(true);   // sin canal mapeado se busca en todo YouTube (con la guarda del título); también en los reintentos
  let depuracionTorneo = null;   // meleeDebug de fetchMeleeItems (por qué un torneo salió sin Top 8, sin canal, sin cuota...)

  // Arma el archivo de un torneo con el constructor de siempre. Los clips ya resueltos (clipState) no se vuelven a buscar.
  async function armar(t) {
    const r = await fetchMeleeItems(new Map(), [], [], clipState, { torneos: [{ bracketUrl: t.bracketUrl, name: t.name }], permitirSinCanal: true, busquedaAbierta: true });
    depuracionTorneo = r.meleeDebug || null;
    const item = (r.archiveItems || [])[0];
    if (!item) return null;
    item.legacy = true;
    item.pubDate = new Date(t.startAt * 1000).toISOString();   // fecha real del torneo, no la de liberación
    for (const [g, v] of r.newClipState || []) clipState.set(g, v);
    return { item, incompleto: top8Incompleto(r.meleeDebug) };
  }
  const quitar = nombre => { let previo = null; for (let i = items.length - 1; i >= 0; i--) if (items[i].source === nombre) { previo = items[i]; items.splice(i, 1); } return previo; };
  const marcarPendiente = (slug, incompleto, intentos) => {
    if (incompleto && intentos < REINTENTO_CLIPS_MAX) estado.pendientesClips[slug] = { intentos, ultimo: ahora.toISOString() };
    else delete estado.pendientesClips[slug];
  };

  // (A) LEGACY_REPROCESAR=<slug>: vuelve a armar un torneo ya liberado (para corregir un archivo o diagnosticar). Conserva su fecha de liberación
  // y no corre la de la próxima. OJO: cada reproceso gasta búsquedas de YouTube (los clips ya resueltos se reutilizan).
  const reprocesar = process.env.LEGACY_REPROCESAR;
  let hecho = false;
  if (reprocesar) {
    const t = (cola.torneos || []).find(x => x.slug === reprocesar);
    if (!t) console.error(`✗ Melee legacy · LEGACY_REPROCESAR="${reprocesar}" no está en la cola`);
    else {
      console.log(`Melee legacy · reprocesando "${t.name}"`);
      const previo = quitar(t.name);
      const r = await armar(t);
      if (r) { r.item.liberadoAt = previo?.liberadoAt || ahora.toISOString(); items.unshift(r.item); marcarPendiente(t.slug, r.incompleto, (estado.pendientesClips[t.slug]?.intentos || 0) + 1); }
      else if (previo) items.unshift(previo);   // si falló, no se pierde lo que ya estaba
      hecho = true;
    }
  }

  // (B) Un torneo ya liberado con clips pendientes (cuota agotada, tope de búsquedas, VODs todavía no subidos): se completa en una corrida posterior.
  if (!hecho) {
    const debido = Object.entries(estado.pendientesClips).find(([, p]) => ahora.getTime() - new Date(p.ultimo).getTime() >= REINTENTO_CLIPS_CADA_MS);
    const t = debido && (cola.torneos || []).find(x => x.slug === debido[0]);
    if (t) {
      console.log(`Melee legacy · completando clips pendientes de "${t.name}" (intento ${debido[1].intentos + 1}/${REINTENTO_CLIPS_MAX})`);
      const previo = quitar(t.name);
      const r = await armar(t);
      if (r) { r.item.liberadoAt = previo?.liberadoAt || ahora.toISOString(); items.unshift(r.item); marcarPendiente(t.slug, r.incompleto, debido[1].intentos + 1); }
      else { if (previo) items.unshift(previo); marcarPendiente(t.slug, true, debido[1].intentos + 1); }
    }
  }

  // (C) La liberación semanal.
  const sel = elegirSiguiente({ cola, estado, ahora: ahora.getTime(), cadaDias: Number(process.env.LEGACY_CADA_DIAS || 7), forzar: process.env.LEGACY_FORZAR === "1" });
  console.log(`Melee legacy · ${sel.motivo} (pendientes: ${sel.pendientes})${sel.proxima ? ` · próxima liberación ${sel.proxima}` : ""}`);
  if (sel.torneo && !hecho) {
    const t = sel.torneo;
    console.log(`Melee legacy · liberando "${t.name}" (${new Date(t.startAt * 1000).toISOString().slice(0, 10)})`);
    const r = await armar(t);
    if (r) {
      r.item.liberadoAt = ahora.toISOString();
      items.unshift(r.item);
      estado.liberados.push({ slug: t.slug, name: t.name, liberadoAt: ahora.toISOString() });
      estado.ultimaLiberacion = ahora.toISOString();
      marcarPendiente(t.slug, r.incompleto, 0);
    } else {
      estado.intentos[t.slug] = (estado.intentos[t.slug] || 0) + 1;
      console.error(`✗ Melee legacy · "${t.name}" no produjo archivo (intento ${estado.intentos[t.slug]}/${MAX_INTENTOS})`);
      if (estado.intentos[t.slug] >= MAX_INTENTOS) estado.omitidos.push({ slug: t.slug, name: t.name, motivo: "sin archivo tras 3 intentos", en: ahora.toISOString() });
    }
  }

  // Los VODs de rondas tempranas pueden aparecer después: mismo reintento acotado que usa melee.json.
  await reintentarClipsSinVideo(items.filter(i => i.esArchivo), clipState);

  estado.clips = Object.fromEntries(clipState);
  const total = (cola.torneos || []).length;
  salida.generatedAt = ahora.toISOString();
  salida.categories = [{ cat: "Melee", items }];
  salida.depuracion = { corrida: ahora.toISOString(), meleeDebug: depuracionTorneo, vodClipDebug, docClipDebug };   // solo la última corrida
  salida.cola = { total, liberados: estado.liberados.length, omitidos: estado.omitidos.length, restantes: Math.max(0, total - estado.liberados.length - estado.omitidos.length), conClipsPendientes: Object.keys(estado.pendientesClips).length };
  await mkdir(D, { recursive: true });
  await writeFile(SALIDA, JSON.stringify(salida, null, 1));
  await writeFile(ESTADO, JSON.stringify(estado, null, 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
