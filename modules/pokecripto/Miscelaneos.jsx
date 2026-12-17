// Misceláneos (16-dic-2026): UNA colección con todas las ediciones no principales; cada edición es un set dentro de la vista de colección.
import { pokemonVariantesUrl, fetchJsonSafe } from "../shared/constants.js";
import { PLANTILLA_IMAGEN_POKEMON } from "./lib/imagen-variante.mjs";
import { rutaHist, histMesDeShard, CAT_JUEGO } from "./lib/historial-pool.mjs";
const { useState, useEffect } = React;
let memoria = null; // catálogo ya cargado en esta sesión

function printsDe(g) {
  const hoy = new Date().toISOString().slice(0, 10);
  return g.cartas.map(([pid, sub, nombre, numero, rareza, sufijo, market, low, high]) => {
    const image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid);
    return {
      cardId: `misc-${pid}|${sub}`, name: nombre, setName: g.nombre, setId: `misc-${g.id}`, releaseDate: g.fecha, carpeta: "misc:todas",
      number: numero.split("/")[0], rarity: rareza, artist: "", image, imageHd: image.replace("_200w", "_in_1000x1000"),
      tcgcsvKey: `${pid}|${sub}`, tcgcsvGrupo: g.id, tcgcsvPid: pid, tcgcsvSub: sub, varianteEtiqueta: [sub, sufijo].filter(Boolean).join(" · "),
      tcgMarket: market ?? null, tcgLow: low ?? null, tcgHigh: high ?? null, tcgUpdated: market != null ? hoy : null,
      priceHistory: market != null ? [{ date: hoy, market, low: low ?? null, high: high ?? null, tid: String(pid), var: sub || null }] : [],
    };
  }).sort((a, b) => (parseInt(a.number) || 0) - (parseInt(b.number) || 0));
}

export async function historialDePrint(p) {
  const hist = await fetchJsonSafe(pokemonVariantesUrl("index").replace("pokemon-variantes/index.json", rutaHist(CAT_JUEGO.pokemon, p.tcgcsvGrupo)));
  return (hist && histMesDeShard(hist, p.tcgcsvKey)) || null;
}

export function Miscelaneos({ volver, onAbrir }) {
  const [avance, setAvance] = useState("Cargando…");
  useEffect(() => {
    let vivo = true;
    (async () => {
      if (memoria) return onAbrir(memoria);
      const datos = await fetchJsonSafe(pokemonVariantesUrl("miscelaneos"));
      if (!vivo) return;
      const lista = datos ? datos.grupos.flatMap(printsDe) : [];
      if (!lista.length) return setAvance("No se pudo cargar el catálogo.");
      memoria = lista;
      onAbrir(lista);
    })();
    return () => { vivo = false; };
  }, []);
  return <div style={{ fontFamily: "'DM Sans',sans-serif", color: "#888" }}>
    <button onClick={volver} style={{ background: "transparent", border: "none", fontSize: 20, color: "#888", cursor: "pointer", padding: 0, marginRight: 10 }}>←</button>
    📦 {avance}
  </div>;
}
