// lib/melee-narration.mjs
// ─────────────────────────────────────────────────────────────────────────────
// Narración del resumen de un torneo de Melee con Gemini. Compartido por
// build-melee.mjs (al archivar un torneo) y regen-melee-summaries.mjs
// (regeneración retroactiva de los ya archivados).
//
// Plan A: con búsqueda web (grounding) para contexto histórico real.
// Plan B: si el grounding no está disponible (cuota del free tier: 429), se
// narra SOLO con los datos entregados y un prompt que prohíbe agregar contexto
// que no esté ahí -- resumen más plano pero sin datos inventados.
// Devuelve null si Gemini no responde en ningún plan (el llamador conserva el
// resumen mecánico).
// ─────────────────────────────────────────────────────────────────────────────
import { callGemini, geminiStatus } from "./gemini.mjs";

const limpiarNombre = n => { if (!n) return n; const i = n.lastIndexOf("|"); return i === -1 ? n.trim() : n.slice(i + 1).trim(); };

// "Camino al título": los sets del Top 8 en orden de juego, con marcador, seeds y personajes -- el material con el que un
// comentarista cuenta una historia (de dónde venía cada uno, quién eliminó a quién), en vez de recitar la tabla final.
// `matches`: [{ronda, orden, ganador:{nombre,seed,pj,juegosGanados}, perdedor:{...}}]. `completo`: si es la lista entera del Top 8
// (build) o solo los sets con video (regeneración retroactiva): solo con la lista completa se afirman datos como "llegó invicto".
export function describirCaminoAlTitulo(matches, { completo = false } = {}) {
  if (!Array.isArray(matches) || !matches.length) return "";
  const orden = [...matches].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  const jug = j => `${limpiarNombre(j.nombre)} (${[j.seed != null ? `seed ${j.seed}` : null, j.pj || null].filter(Boolean).join(", ") || "s/d"})`;
  const lineas = orden.map(m => {
    const marcador = m.ganador?.juegosGanados != null && m.perdedor?.juegosGanados != null ? ` ${m.ganador.juegosGanados}-${m.perdedor.juegosGanados}` : " venció a";
    return `- ${m.ronda}: ${jug(m.ganador)}${marcador} ${jug(m.perdedor)}`;
  });
  let derivados = "";
  if (completo) {
    const ultimo = orden[orden.length - 1];
    const campeon = limpiarNombre(ultimo.ganador.nombre), final = limpiarNombre(ultimo.perdedor.nombre);
    const derrotas = n => orden.filter(m => limpiarNombre(m.perdedor.nombre) === n);
    const dC = derrotas(campeon), dF = derrotas(final);
    const frase = (n, d) => d.length ? `perdió ${d.length} set(s) en el Top 8 (${d.map(m => `${m.ronda} ante ${limpiarNombre(m.ganador.nombre)}`).join("; ")})` : "no perdió ningún set en el Top 8";
    derivados = `\nDatos derivados del Top 8 (confiables, la lista está completa): ${campeon} ${frase(campeon, dC)}; ${final} ${frase(final, dF)}.`;
  } else {
    derivados = "\nOjo: esta lista puede estar INCOMPLETA (solo los sets con video): no afirmes que alguien llegó invicto ni cuántos sets perdió.";
  }
  return `Camino al título -- sets del Top 8 en orden de juego (marcador = juegos ganados por el primero y por el segundo):\n${lineas.join("\n")}${derivados}`;
}

export function buildNarrationPrompt({ tournamentName, datos, grounded }) {
  const contexto = grounded
    ? `Usá la búsqueda web para confirmar contexto real: rachas, primera vez que X le gana a Y, importancia de un resultado dentro de la temporada, etc. -- SOLO si lo podés confirmar con una fuente real. Si no encontrás contexto verificable, quedate con lo que muestran los datos, sin inventar superlativos ("primera vez", "el único", "el más joven en...") sin haberlos confirmado. Es preferible una crónica más acotada y correcta que una rica pero con datos inventados.`
    : `NO tenés acceso a búsqueda web en este momento: usá EXCLUSIVAMENTE los datos de arriba (marcadores, seeds, personajes, orden de las rondas). No agregues contexto histórico, rachas, "primera vez", "el único", récords ni resultados de otros torneos que no estén en esos datos. Es preferible una crónica más acotada y correcta que una rica pero con datos inventados.`;
  return `Sos comentarista y analista de Super Smash Bros. Melee. Escribí la crónica del resultado de un torneo, en español, para un fanático que no pudo seguirlo. Voz de comentarista deportivo: ritmo, tensión y criterio -- contás LA HISTORIA del torneo, no leés una tabla de posiciones.

Reglas de estilo:
- Arrancá por el hilo de la historia (una corrida, una remontada, un duelo, el upset que cambió el bracket), NO por quién ganó ni por una lista de puestos.
- Las posiciones solo entran cuando sirven a la historia, con una frase corta como máximo. Nunca enumeres puestos.
- Apoyate en 2 o 3 datos concretos de los de abajo: el marcador de un set, el seed contra el puesto final, el duelo de personajes, de dónde venía el campeón.
- Evitá el lenguaje de tabla: "se quedó con el título", "completó el podio", "alcanzó el cuarto lugar", "compartieron el quinto puesto".
- Tomá posición con criterio (qué fue lo más llamativo y por qué), pero todo lo que afirmes tiene que salir de los datos.
- No inventes ambiente ni circunstancias que los datos no traen: duración ("una semana de dominio"), público, nervios, trayectorias de días previos. El color lo ponés con el ritmo y con los datos, no con hechos nuevos.
- Entre 3 y 5 oraciones, un solo párrafo; una oración corta de impacto está bien. Variá el ritmo.

Un ejemplo del tono buscado, con marcadores en lugar de datos (NO copies su contenido): "Nadie vio venir a [Jugador 1] en esta final: [seed N], con [personaje], había eliminado a [Jugador 2] por [marcador] y ahora le ponía a [Jugador 3] contra las cuerdas. Pero [Jugador 3] ya había sobrevivido a [dato del bracket]..., y [cierre con lo que decidió el título]."

Nombres SIN el tag de equipo/sponsor (solo el nombre de jugador, ya vienen así abajo -- no los reconstruyas con equipo).

Torneo: ${tournamentName}
${datos}

${contexto}

Devolvé SOLO el texto de la crónica, sin preámbulo, sin markdown, sin comillas.`;
}

export async function narrateResult(tournamentName, datos) {
  let texto = await callGemini(
    buildNarrationPrompt({ tournamentName, datos, grounded: true }),
    { useSearch: true, maxOutputTokens: 1024, timeoutMs: 90000 }
  );
  if (!texto) {
    console.log(`  · sin grounding (${geminiStatus.lastError || "sin detalle"}) -- narrando solo con los datos del torneo`);
    texto = await callGemini(
      buildNarrationPrompt({ tournamentName, datos, grounded: false }),
      { maxOutputTokens: 1024, timeoutMs: 90000 }
    );
  }
  return texto ? texto.trim() : null;
}
