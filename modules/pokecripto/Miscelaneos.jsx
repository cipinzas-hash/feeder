// Carpeta Misceláneos (16-dic-2026): lista de ediciones no principales; cada una se abre en la vista de colección de siempre.
import { pokemonVariantesUrl, fetchJsonSafe } from "../shared/constants.js";
import { PLANTILLA_IMAGEN_POKEMON } from "./lib/imagen-variante.mjs";
import { rutaHist, histMesDeShard, CAT_JUEGO } from "./lib/historial-pool.mjs";
import { esMiscelanea } from "./lib/miscelaneos.mjs";
const { useState, useEffect } = React;
const f = { fontFamily: "'DM Sans',sans-serif" };
const caja = { ...f, width: "100%", textAlign: "left", background: "#151515", border: "1px solid #2a2a2a", borderRadius: 10, color: "#fff", padding: "10px 12px", marginBottom: 6, cursor: "pointer" };
const datos = ruta => fetchJsonSafe(pokemonVariantesUrl("index").replace("pokemon-variantes/index.json", ruta));

export function Miscelaneos({ volver, onAbrir }) {
  const [grupos, setGrupos] = useState(null);
  const [cargando, setCargando] = useState(null);
  useEffect(() => { fetchJsonSafe(pokemonVariantesUrl("index")).then(d => setGrupos(d ? d.grupos.filter(g => esMiscelanea(g.nombre)) : [])); }, []);
  const abrir = async g => {
    setCargando(g.id);
    const [sh, hist] = await Promise.all([fetchJsonSafe(pokemonVariantesUrl(g.id)), datos(rutaHist(CAT_JUEGO.pokemon, g.id))]);
    if (!sh) return setCargando(null);
      const hoy = new Date().toISOString().slice(0, 10), lista = [];
      const todas = [...Object.entries(sh.cartas || {}), ...Object.entries(sh.u || {}).map(([k, u]) => [k, [[u[0], u[1], "", u[3] ?? null, null, null, 0, u[2]]]])];
      for (const [k, vs] of todas) for (const [pid, sub, sufijo, market, low, high, gs, rareza] of vs) {
        const key = `${pid}|${sub}`, image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid);
        lista.push({
          cardId: `misc-${key}`, name: (sh.n && sh.n[k]) || k.split("|")[1], setName: g.nombre, setId: `misc-${g.id}`, releaseDate: g.fecha, carpeta: `misc:${g.id}`, number: k.split("|")[0], rarity: rareza || "", artist: "",
          image, imageHd: image.replace("_200w", "_in_1000x1000"), tcgcsvKey: key, tcgcsvGrupo: gs || g.id, tcgcsvPid: pid, tcgcsvSub: sub, varianteEtiqueta: [sub, sufijo].filter(Boolean).join(" · "),
          tcgMarket: market ?? null, tcgLow: low ?? null, tcgHigh: high ?? null, tcgUpdated: market != null ? hoy : null,
          priceHistory: market != null ? [{ date: hoy, market, low: low ?? null, high: high ?? null, tid: String(pid), var: sub || null }] : [],
          histMes: (hist && histMesDeShard(hist, key)) || undefined,
        });
      }
      lista.sort((a, b) => (parseInt(a.number) || 0) - (parseInt(b.number) || 0));
    if (lista.length) onAbrir(g.nombre, lista); else setCargando(null);
  };
  return <div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
      <button onClick={volver} style={{ background: "transparent", border: "none", fontSize: 20, color: "#888", cursor: "pointer", padding: 0 }}>←</button>
      <div style={{ fontFamily: "'Caveat',cursive", fontSize: 22, fontWeight: 700, color: "#fff" }}>📦 Misceláneos</div>
    </div>
    {!grupos ? <div style={{ ...f, color: "#888" }}>Cargando…</div> : grupos.length === 0 ? <div style={{ ...f, color: "#888" }}>No se pudo cargar el catálogo.</div>
      : grupos.map(g => <button key={g.id} style={caja} disabled={cargando != null} onClick={() => abrir(g)}>{g.nombre}<span style={{ float: "right", color: "#666" }}>{cargando === g.id ? "cargando…" : (g.fecha || "").slice(0, 4)}</span></button>)}
  </div>;
}
