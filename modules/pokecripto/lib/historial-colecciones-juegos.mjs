// Historial mensual del valor de cada colección en Yu-Gi-Oh! y Digimon (8-dic-2026), con el mismo formato que el de Pokémon
// (lib/colecciones.mjs: registrarSnapshotMes / serieColeccion / variacionMensual). Pokémon lo arma un bot desde el inventario; acá se registra
// desde la propia app cada vez que se abre el catálogo del juego (un snapshot por colección y mes, el último valor del mes), así que empieza
// a acumularse desde hoy. Sin React ni red.
import { resumenFilas } from "./juegos.mjs";
import { sumarAvances, TOTAL_COLECCIONES } from "./colecciones.mjs";

export const claveHistorial = juego => `angst-${juego}-colecciones-historial-v1`;   // clave de localStorage; declarada en core/persistence.js para que viaje en el export

// cols: datos.colecciones ([{id, nombre}]); cartasDe(colId) → cartas de esa colección; filas: las filas de inventario de ESE juego.
// → { [nombre]: {total, conseguidas, valorTotal, valorConseguido, conPrecio}, "*": suma de todas } listo para registrarSnapshotMes.
export function avancesDeJuego(cols, cartasDe, filas) {
  const porColeccion = {};
  for (const c of cols || []) {
    const r = resumenFilas(cartasDe(c.id), (filas || []).filter(x => x.carpeta === c.nombre));
    porColeccion[c.nombre] = { total: r.total, conseguidas: r.conseguidas, valorTotal: r.valorTotal, valorConseguido: r.valorConseguido, conPrecio: r.total - r.sinPrecio };
  }
  return { ...porColeccion, [TOTAL_COLECCIONES]: sumarAvances(Object.values(porColeccion)) };
}
