// Foto exacta de cada variante de Pokémon (13-dic-2026): cada variante del catálogo trae el `pid` de su producto de TCGplayer, y ese producto tiene su
// propia foto (los sellos de liga/prerelease, Prize Pack, Jumbo y los patrones son productos aparte, con la marca a la vista). Es la misma CDN que ya usa
// Yu-Gi-Oh!/Digimon (`imgTpl` + pid). Limitación: Normal y Reverse suelen ser el MISMO producto (mismo pid) y comparten foto; la ficha lo avisa con una etiqueta.
// Cada función devuelve una lista de URLs para probar en orden (FotoFB pasa a la siguiente si una falla); al final siempre va la foto de set+número de antes.
import { urlImagen, urlImagenGrande } from "../../tcgcrypto/logica.js";

export const PLANTILLA_IMAGEN_POKEMON = "https://tcgplayer-cdn.tcgplayer.com/product/{id}_200w.jpg";

const unicas = l => l.filter((u, i) => u && l.indexOf(u) === i);

// orden: "mini" (listas y grillas: 200w primero), "ficha" (ilustración de la ficha: 400w primero), "hd" (pantalla completa: 1000x1000 primero)
export function urlsFotoProducto(pid, { orden = "ficha", respaldo = [] } = {}) {
  const resp = (respaldo || []).filter(Boolean);
  if (!pid) return unicas(resp);
  const t = PLANTILLA_IMAGEN_POKEMON, a = urlImagen(t, pid, 200), b = urlImagen(t, pid, 400), g = urlImagenGrande(pid);
  const lista = orden === "mini" ? [a, b, g] : orden === "hd" ? [g, b, a] : [b, g, a];
  return unicas([...lista, ...resp]);
}

// ¿otra variante de la carta usa el mismo producto (y por lo tanto la misma foto)? Ej.: Normal y Reverse Holofoil de Risky Ruins (pid 654466)
export const comparteFoto = (vs, v) => !!v && v.pid != null && Array.isArray(vs) && vs.some(x => x.key !== v.key && x.pid === v.pid);

// Producto de TCGplayer de una fila: el de su variante (`tcgcsvPid`) o, si no tiene variante, el que el bot le amarró para cotizarla (`precioProd` = "pid|subtipo").
// Así la foto es SIEMPRE la del producto que se está cotizando (sellos, Prize Pack, Jumbo…), no la genérica de set+número. Sin producto: la de siempre.
export const pidDeFila = c => {
  if (!c) return null;
  if (c.tcgcsvPid) return c.tcgcsvPid;
  const m = /^(\d+)\|/.exec(c.precioProd || "");
  return m ? Number(m[1]) : null;
};
export const urlsMiniDeFila = c => urlsFotoProducto(pidDeFila(c), { orden: "mini", respaldo: [c && c.image] });
export const fotoHdDeFila = c => (pidDeFila(c)
  ? urlsFotoProducto(pidDeFila(c), { orden: "hd", respaldo: [c.imageHd, c.image] })[0]
  : (c && (c.imageHd || c.image)) || null);
