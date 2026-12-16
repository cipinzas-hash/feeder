// Carpeta Misceláneos (16-dic-2026): prints de ediciones no principales, cada uno con su foto, precio y gráfico (ficha de siempre).
import { pokemonVariantesUrl, fetchJsonSafe } from "../shared/constants.js";
import { PLANTILLA_IMAGEN_POKEMON } from "./lib/imagen-variante.mjs";
import { rutaHist, histMesDeShard, CAT_JUEGO } from "./lib/historial-pool.mjs";
import { esMiscelanea } from "./lib/miscelaneos.mjs";
const { useState, useEffect } = React;
const f = { fontFamily: "'DM Sans',sans-serif" };
const caja = { ...f, width: "100%", textAlign: "left", background: "#151515", border: "1px solid #2a2a2a", borderRadius: 10, color: "#fff", padding: "10px 12px", marginBottom: 6, cursor: "pointer" };
const datos = ruta => fetchJsonSafe(pokemonVariantesUrl("index").replace("pokemon-variantes/index.json", ruta));
let ultimaSel = null; // vuelve a la misma edición al regresar

export function Miscelaneos({ inv, saveInventario, miscRef, onAbrir, volver }) {
  const [grupos, setGrupos] = useState(null);
  const [sel, setSel0] = useState(ultimaSel);
  const setSel = g => { ultimaSel = g; setSel0(g); };
  const [prints, setPrints] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => { fetchJsonSafe(pokemonVariantesUrl("index")).then(d => setGrupos(d ? d.grupos.filter(g => esMiscelanea(g.nombre)) : [])); }, []);
  useEffect(() => {
    let vivo = true; setPrints(null); setQ("");
    if (!sel) return undefined;
    Promise.all([fetchJsonSafe(pokemonVariantesUrl(sel.id)), datos(rutaHist(CAT_JUEGO.pokemon, sel.id))]).then(([sh, hist]) => {
      if (!vivo) return;
      if (!sh) return setPrints([]);
      const hoy = new Date().toISOString().slice(0, 10), lista = [];
      const todas = [...Object.entries(sh.cartas || {}), ...Object.entries(sh.u || {}).map(([k, u]) => [k, [[u[0], u[1], "", u[3] ?? null, null, null, 0, u[2]]]])];
      for (const [k, vs] of todas) for (const [pid, sub, sufijo, market, low, high, gs, rareza] of vs) {
        const key = `${pid}|${sub}`, image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid);
        lista.push({
          ref: `misc:${key}`, cardId: `misc-${key}`, name: (sh.n && sh.n[k]) || k.split("|")[1], set: sel.nombre, setName: sel.nombre, number: k.split("|")[0], rarity: rareza || "", artist: "",
          image, imageHd: image.replace("_200w", "_in_1000x1000"), tcgcsvKey: key, tcgcsvGrupo: gs || sel.id, tcgcsvPid: pid, tcgcsvSub: sub, varianteEtiqueta: [sub, sufijo].filter(Boolean).join(" · "),
          tcgMarket: market ?? null, tcgLow: low ?? null, tcgHigh: high ?? null, tcgUpdated: market != null ? hoy : null,
          priceHistory: market != null ? [{ date: hoy, market, low: low ?? null, high: high ?? null, tid: String(pid), var: sub || null }] : [],
          histMes: (hist && histMesDeShard(hist, key)) || undefined,
        });
      }
      lista.sort((a, b) => (parseInt(a.number) || 0) - (parseInt(b.number) || 0));
      lista.forEach(p => miscRef.current.set(p.ref, p));
      setPrints(lista);
    });
    return () => { vivo = false; };
  }, [sel]);

  const seguidas = new Set((inv || []).filter(r => r.carpeta === "Price Watch").map(r => r.tcgcsvKey));
  const seguir = p => {
    if (seguidas.has(p.tcgcsvKey)) return;
    const { ref, setName, ...fila } = p;
    saveInventario(prev => [...(prev || []), { ...fila, id: ref, setCode: "", costoUSD: 0, precioVentaUSD: 0, condicion: "NM", estado: "hunting", carpeta: "Price Watch", cantidad: 1, notas: "", fechaCompra: null, fechaVenta: null, precioVendidoUSD: null }]);
  };
  const ver = (prints || []).filter(p => `${p.name} ${p.number}`.toLowerCase().includes(q.toLowerCase()));
  const visibles = ver.slice(0, q ? 150 : 90);

  return <div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
      <button onClick={() => sel ? setSel(null) : volver()} style={{ background: "transparent", border: "none", fontSize: 20, color: "#888", cursor: "pointer", padding: 0 }}>←</button>
      <div style={{ fontFamily: "'Caveat',cursive", fontSize: 22, fontWeight: 700, color: "#fff" }}>📦 {sel ? sel.nombre : "Misceláneos"}</div>
    </div>
    {!sel && (!grupos ? <div style={{ ...f, color: "#888" }}>Cargando…</div> : grupos.length === 0 ? <div style={{ ...f, color: "#888" }}>No se pudo cargar el catálogo.</div>
      : grupos.map(g => <button key={g.id} style={caja} onClick={() => setSel(g)}>{g.nombre}<span style={{ float: "right", color: "#666" }}>{(g.fecha || "").slice(0, 4)}</span></button>))}
    {sel && !prints && <div style={{ ...f, color: "#888" }}>Cargando…</div>}
    {sel && prints && <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar carta o número" style={{ ...caja, cursor: "text" }} />}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
      {sel && visibles.map(p => <div key={p.ref} style={{ ...f, textAlign: "center", color: "#fff", minWidth: 0 }}>
        <img src={p.image} loading="lazy" alt={p.name} onClick={() => onAbrir(p.ref, visibles.map(x => x.ref))} style={{ width: "100%", borderRadius: 6, cursor: "pointer" }} />
        <div style={{ fontSize: 10, color: "#aaa", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name} #{p.number}</div>
        <div style={{ fontSize: 9, color: "#666" }}>{p.varianteEtiqueta || "Normal"}</div>
        <button onClick={() => seguir(p)} style={{ background: "transparent", border: "1px solid #333", borderRadius: 8, color: "#fff", fontSize: 11, padding: "3px 8px" }}>{p.tcgMarket != null ? `$${Number(p.tcgMarket).toFixed(2)}` : "—"} {seguidas.has(p.tcgcsvKey) ? "✓" : "🎯"}</button>
      </div>)}
    </div>
    {sel && ver.length > visibles.length && <div style={{ ...f, fontSize: 12, color: "#888", marginTop: 8 }}>Mostrando {visibles.length} de {ver.length}. Usa el buscador.</div>}
  </div>;
}
