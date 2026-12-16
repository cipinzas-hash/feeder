// Etiqueta de set con su año: «Prismatic Evolutions (2025)». Un solo lugar para toda la app (issue #52).
// La tabla se baja una vez por dispositivo y solo la del juego que se mira (Pokémon usa el índice de variantes, que ya se descarga).
import { fetchDataJson } from "../shared/catalog.js";
import { conAnio, anioDeFecha, anioPokemon, anioDeTabla } from "./lib/anios-sets.mjs";

const { useState, useEffect } = React;
const cache = { datos: {}, pedidos: new Set(), subs: new Set() };
const ruta = juego => (juego === "pokemon" ? "pokemon-variantes/index.json" : `set-anios-${juego}.json`);

function cargar(juego) {
  if (cache.datos[juego] || cache.pedidos.has(juego)) return;
  cache.pedidos.add(juego);
  fetchDataJson(ruta(juego)).then(d => { if (d) { cache.datos[juego] = d; cache.subs.forEach(fn => fn()); } }).catch(() => {}).finally(() => cache.pedidos.delete(juego));
}
export const anioDeSet = (juego, nombre) => (juego === "pokemon" ? anioPokemon(cache.datos.pokemon, nombre) : anioDeTabla(cache.datos[juego], nombre));

// Devuelve (nombreSet, fechaOpcional) → «Nombre (año)». Con `fecha` (p. ej. releaseDate de pokemontcg.io) no hace falta la tabla.
export function useEtiquetaSet(juego) {
  const [, tick] = useState(0);
  useEffect(() => {
    const fn = () => tick(n => n + 1);
    cache.subs.add(fn); cargar(juego);
    return () => { cache.subs.delete(fn); };
  }, [juego]);
  return (nombre, fecha) => conAnio(nombre, (fecha && anioDeFecha(fecha)) || anioDeSet(juego, nombre));
}
