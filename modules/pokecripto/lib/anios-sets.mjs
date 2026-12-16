// Año de lanzamiento de cada set (issue #52). Se cruza por NOMBRE DE SET al mostrar; no se guarda en cada carta (el inventario no crece).
//  · Pokémon: `fecha` de cada grupo en pokemon-variantes/index.json (publishedOn de TCGplayer); el nombre del set de la app se empareja con
//    la misma equivalencia que usa la cotización (grupoDeSet: alias, exacto, compatible).
//  · Yu-Gi-Oh!/Digimon: set-anios-<juego>.json = { "nombre del set": "2025" }, generado en el proceso diario de tcgcrypto.
import { fechaSetISO } from "./fechas-sets.mjs";
import { grupoDeSet } from "./variantes-pokemon.mjs";

export const anioDeFecha = f => fechaSetISO(f).slice(0, 4);
export const conAnio = (nombre, anio) => (nombre && anio ? `${nombre} (${anio})` : nombre || "");
export const anioPokemon = (indice, nombreSet) => { const g = nombreSet ? grupoDeSet(indice, nombreSet) : null; return g ? anioDeFecha(g.fecha) : ""; };
export const anioDeTabla = (tabla, nombreSet) => (tabla && nombreSet && /^\d{4}$/.test(tabla[nombreSet] || "") ? tabla[nombreSet] : "");
// TCGplayer le pone la fecha del día de importación a muchos sets antiguos (15-dic-2026: 14 de Pokémon y 18 de Yu-Gi-Oh!, p. ej. POP Series o
// Duelist Genesis). Una fecha RECIENTE compartida por muchos sets es ese marcador, no un lanzamiento: se trata como «sin fecha» (mejor sin año que falso).
export function fechasMarcador(fechas, hoy = new Date().toISOString().slice(0, 10), { minimo = 8, dias = 30 } = {}) {
  const cuenta = new Map(), limite = Date.parse(hoy + "T12:00:00Z") - dias * 864e5;
  for (const f of fechas || []) { const d = fechaSetISO(f); if (d && Date.parse(d + "T12:00:00Z") >= limite) cuenta.set(d, (cuenta.get(d) || 0) + 1); }
  return new Set([...cuenta].filter(([, n]) => n >= minimo).map(([d]) => d));
}
// {nombre: año} a partir de los arreglos paralelos del catálogo (sets + setFechas)
export function tablaAnios(sets, fechas, hoy) {
  const t = {}, marcador = fechasMarcador(fechas, hoy);
  (sets || []).forEach((n, i) => { const f = fechaSetISO(fechas && fechas[i]), a = f && !marcador.has(f) ? f.slice(0, 4) : ""; if (n && a && !(n in t)) t[n] = a; });
  return t;
}
