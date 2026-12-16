// Misceláneos (16-dic-2026): UNA colección con todas las ediciones no principales; cada edición es un set dentro de la vista de colección.
import { pokemonVariantesUrl, fetchJsonSafe } from "../shared/constants.js";
import { PLANTILLA_IMAGEN_POKEMON } from "./lib/imagen-variante.mjs";
import { rutaHist, histMesDeShard, CAT_JUEGO } from "./lib/historial-pool.mjs";
import { esMiscelanea } from "./lib/miscelaneos.mjs";
const { useState, useEffect } = React;
let memoria = null; // catálogo ya cargado en esta sesión

function printsDe(g, sh) {
  const hoy = new Date().toISOString().slice(0, 10), lista = [];
  const todas = [...Object.entries(sh.cartas || {}), ...Object.entries(sh.u || {}).map(([k, u]) => [k, [[u[0], u[1], "", u[3] ?? null, null, null, 0, u[2]]]])];
  for (const [k, vs] of todas) for (const [pid, sub, sufijo, market, low, high, gs, rareza] of vs) {
    const key = `${pid}|${sub}`, image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid);
    lista.push({
      cardId: `misc-${key}`, name: (sh.n && sh.n[k]) || k.split("|")[1], setName: g.nombre, setId: `misc-${g.id}`, releaseDate: g.fecha, carpeta: "misc:todas",
      number: k.split("|")[0], rarity: rareza || "", artist: "", image, imageHd: image.replace("_200w", "_in_1000x1000"),
      tcgcsvKey: key, tcgcsvGrupo: gs || g.id, tcgcsvPid: pid, tcgcsvSub: sub, varianteEtiqueta: [sub, sufijo].filter(Boolean).join(" · "),
      tcgMarket: market ?? null, tcgLow: low ?? null, tcgHigh: high ?? null, tcgUpdated: market != null ? hoy : null,
      priceHistory: market != null ? [{ date: hoy, market, low: low ?? null, high: high ?? null, tid: String(pid), var: sub || null }] : [],
    });
  }
  return lista.sort((a, b) => (parseInt(a.number) || 0) - (parseInt(b.number) || 0));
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
      const indice = await fetchJsonSafe(pokemonVariantesUrl("index"));
      const grupos = indice ? indice.grupos.filter(g => esMiscelanea(g.nombre)) : [];
      const lista = []; let fallos = 0;
      for (let i = 0; i < grupos.length && vivo; i += 8) {
        const lote = grupos.slice(i, i + 8), datos = await Promise.all(lote.map(g => fetchJsonSafe(pokemonVariantesUrl(g.id))));
        lote.forEach((g, j) => { if (datos[j]) lista.push(...printsDe(g, datos[j])); else fallos++; });
        if (vivo) setAvance(`Cargando ${Math.min(i + 8, grupos.length)} de ${grupos.length} sets…`);
      }
      if (!vivo) return;
      if (!lista.length) return setAvance("No se pudo cargar el catálogo.");
      if (!fallos) memoria = lista;
      onAbrir(lista);
    })();
    return () => { vivo = false; };
  }, []);
  return <div style={{ fontFamily: "'DM Sans',sans-serif", color: "#888" }}>
    <button onClick={volver} style={{ background: "transparent", border: "none", fontSize: 20, color: "#888", cursor: "pointer", padding: 0, marginRight: 10 }}>←</button>
    📦 {avance}
  </div>;
}
