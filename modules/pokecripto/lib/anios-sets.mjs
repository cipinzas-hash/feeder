// Año de lanzamiento de cada set (issue #52). Se cruza por NOMBRE DE SET al mostrar; no se guarda en cada carta (el inventario no crece).
//  · Pokémon: `fecha` de cada grupo en pokemon-variantes/index.json (publishedOn de TCGplayer); el nombre del set de la app se empareja con
//    la misma equivalencia que usa la cotización (grupoDeSet: alias, exacto, compatible).
//  · Yu-Gi-Oh!/Digimon: set-anios-<juego>.json = { "nombre del set": "2025" }, generado en el proceso diario de tcgcrypto.
import { fechaSetISO } from "./fechas-sets.mjs";
import { grupoDeSet } from "./variantes-pokemon.mjs";

export const anioDeFecha = f => fechaSetISO(f).slice(0, 4);
export const conAnio = (nombre, anio) => (nombre && anio ? `${nombre} (${anio})` : nombre || "");
// Años VERIFICADOS de sets a los que TCGplayer les puso la fecha de importación (no la de lanzamiento), por id de grupo.
// Fuentes: Serebii y Bulbapedia (POP y EX Trainer Kit: mes de salida de cada uno) y el calendario oficial de 2021 (First Partner Pack: marzo a octubre).
// «Blister Exclusives» y «Miscellaneous Cards & Products» son cajones de TCGplayer con cartas de muchos años: no tienen un lanzamiento.
export const ANIO_GRUPO = {
  1543: "2004",   // EX Trainer Kit 1: Latias & Latios (jun 2004)
  1542: "2006",   // EX Trainer Kit 2: Plusle & Minun (mar 2006)
  1422: "2004",   // POP Series 1 (sep 2004)
  1447: "2005",   // POP Series 2 (ago 2005)
  1442: "2006",   // POP Series 3 (abr 2006)
  1452: "2006",   // POP Series 4 (ago 2006)
  1439: "2007",   // POP Series 5 (mar 2007)
  1432: "2007",   // POP Series 6 (sep 2007)
  1414: "2008",   // POP Series 7 (mar 2008)
  1450: "2008",   // POP Series 8 (sep 2008)
  1446: "2009",   // POP Series 9 (mar 2009)
  2776: "2021",   // First Partner Pack (Galar, Alola, Kalos, Unova, Sinnoh, Hoenn, Johto, Kanto: mar-oct 2021)
  2289: "varios años",   // Blister Exclusives (cajón de TCGplayer)
  2374: "varios años",   // Miscellaneous Cards & Products (cajón de TCGplayer)
};
export const anioPokemon = (indice, nombreSet) => {
  const g = nombreSet ? grupoDeSet(indice, nombreSet) : null;
  return g ? anioDeFecha(g.fecha) || ANIO_GRUPO[g.id] || "" : "";
};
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
