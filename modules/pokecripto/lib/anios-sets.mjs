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
// {nombre: año} a partir de los arreglos paralelos del catálogo (sets + setFechas)
export function tablaAnios(sets, fechas) {
  const t = {};
  (sets || []).forEach((n, i) => { const a = anioDeFecha(fechas && fechas[i]); if (n && a && !(n in t)) t[n] = a; });
  return t;
}
