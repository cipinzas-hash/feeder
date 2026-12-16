// Price Watch › Misceláneos (16-dic-2026): ediciones que no son sets principales, con sus variantes. Catálogo de tcgcsv (sin cupo de consultas).
import { pokemonVariantesUrl, fetchJsonSafe } from "../shared/constants.js";
import { PLANTILLA_IMAGEN_POKEMON } from "./lib/imagen-variante.mjs";
import { esMiscelanea } from "./lib/miscelaneos.mjs";
const { useState, useEffect } = React;
const f = { fontFamily: "'DM Sans',sans-serif" };
const caja = { ...f, width: "100%", textAlign: "left", background: "#151515", border: "1px solid #2a2a2a", borderRadius: 10, color: "#fff", padding: "10px 12px", marginBottom: 6, cursor: "pointer" };

export function Miscelaneos({ inv, saveInventario }) {
  const [abierta, setAbierta] = useState(false);
  const [grupos, setGrupos] = useState(null);
  const [sel, setSel] = useState(null);
  const [shard, setShard] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => { if (abierta && !grupos) fetchJsonSafe(pokemonVariantesUrl("index")).then(d => setGrupos(d ? d.grupos.filter(g => esMiscelanea(g.nombre)) : [])); }, [abierta]);
  useEffect(() => {
    let vivo = true; setShard(null); setQ("");
    if (sel) fetchJsonSafe(pokemonVariantesUrl(sel.id)).then(d => vivo && setShard(d || { cartas: {} }));
    return () => { vivo = false; };
  }, [sel]);

  const seguidas = new Set((inv || []).filter(r => r.carpeta === "Price Watch").map(r => r.tcgcsvKey));
  const seguir = (clave, nombre, v) => {
    const [pid, sub, sufijo, market, low, high, gs, rareza] = v, key = `${pid}|${sub}`, hoy = new Date().toISOString().slice(0, 10);
    if (seguidas.has(key)) return;
    saveInventario(prev => [...(prev || []), {
      id: `misc:${key}`, cardId: `misc-${key}`, name: nombre, set: sel.nombre, setCode: "", number: clave.split("|")[0], rarity: rareza || "", artist: "",
      image: PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid), imageHd: PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid),
      tcgcsvKey: key, tcgcsvGrupo: gs || sel.id, tcgcsvPid: pid, tcgcsvSub: sub, varianteEtiqueta: [sub, sufijo].filter(Boolean).join(" · "),
      tcgMarket: market ?? null, tcgLow: low ?? null, tcgHigh: high ?? null, tcgUpdated: market != null ? hoy : null,
      priceHistory: market != null ? [{ date: hoy, market, low: low ?? null, high: high ?? null, tid: String(pid), var: sub || null }] : [],
      costoUSD: 0, precioVentaUSD: 0, condicion: "NM", estado: "hunting", carpeta: "Price Watch", cantidad: 1, notas: "", fechaCompra: null, fechaVenta: null, precioVendidoUSD: null,
    }]);
  };

  if (!abierta) return <button style={caja} onClick={() => setAbierta(true)}>📦 Misceláneos ›</button>;
  const nombreDe = k => (shard && shard.n && shard.n[k]) || k.split("|")[1];
  const cartas = shard ? [
    ...Object.entries(shard.cartas || {}),
    ...Object.entries(shard.u || {}).map(([k, u]) => [k, [[u[0], u[1], "", u[3] ?? null, null, null, 0, u[2]]]]),
  ].filter(([k]) => `${nombreDe(k)} ${k}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => parseInt(a[0]) - parseInt(b[0])) : [];

  return <div style={{ marginBottom: 16 }}>
    <button style={caja} onClick={() => sel ? setSel(null) : setAbierta(false)}>← 📦 Misceláneos{sel ? ` · ${sel.nombre}` : ""}</button>
    {!sel && (!grupos ? <div style={{ ...f, color: "#888" }}>Cargando…</div> : grupos.length === 0 ? <div style={{ ...f, color: "#888" }}>No se pudo cargar el catálogo.</div>
      : grupos.map(g => <button key={g.id} style={caja} onClick={() => setSel(g)}>{g.nombre}<span style={{ float: "right", color: "#666" }}>{(g.fecha || "").slice(0, 4)}</span></button>))}
    {sel && !shard && <div style={{ ...f, color: "#888" }}>Cargando…</div>}
    {sel && shard && <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar carta o número" style={{ ...caja, cursor: "text" }} />}
    {sel && cartas.slice(0, q ? 200 : 60).map(([k, vs]) => <div key={k} style={{ ...caja, cursor: "default" }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>{nombreDe(k)} <span style={{ color: "#666" }}>#{k.split("|")[0]}</span></div>
      {vs.map(v => { const ya = seguidas.has(`${v[0]}|${v[1]}`); return <div key={`${v[0]}|${v[1]}`} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
        <img src={PLANTILLA_IMAGEN_POKEMON.replace("{id}", v[0])} loading="lazy" alt="" style={{ width: 40, borderRadius: 3 }} />
        <span style={{ flex: 1, fontSize: 12 }}>{[v[1], v[2]].filter(Boolean).join(" · ") || "Normal"}</span>
        <span style={{ fontSize: 13 }}>{v[3] != null ? `$${Number(v[3]).toFixed(2)}` : "—"}</span>
        <button disabled={ya} onClick={() => seguir(k, nombreDe(k), v)} style={{ background: "transparent", border: "1px solid #444", borderRadius: 8, color: "#fff", padding: "4px 8px" }}>{ya ? "✓" : "🎯"}</button>
      </div>; })}
    </div>)}
    {sel && !q && cartas.length > 60 && <div style={{ ...f, fontSize: 12, color: "#888" }}>Mostrando 60 de {cartas.length}. Usa el buscador.</div>}
  </div>;
}
