// «Costos pendientes» (issue #50): una lista con las cartas que ya tienes y no tienen costo. Cada una se responde UNA vez:
// el costo en US$, 0 (regalo / no recuerdo) o saltar. Responder o saltar la saca de la lista para siempre; el costo se edita después en la ficha.
import { leerCosto } from "./lib/costos.mjs";
import { JUEGOS, juegoDe } from "./lib/juegos.mjs";

const { useState } = React;
const f = { fontFamily: "'DM Sans',sans-serif" }, cv = { fontFamily: "'Caveat',cursive" };
const fmtUSD = n => "$" + parseFloat(n || 0).toFixed(2);

export function AvisoCostos({ n, onAbrir }) {
  if (!n) return null;
  return (
    <div data-t="aviso-costos" onClick={onAbrir} style={{ flex: "none", margin: "2px 12px 4px", padding: "4px 10px", borderRadius: 8, background: "#2a2210", border: "1px solid #5a4a1a", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, ...f, fontSize: 11, color: "#e6c229" }}>
      <span style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>💲 {n} carta{n === 1 ? "" : "s"} sin costo · completar</span><span>›</span>
    </div>);
}

function Fila({ c, onResponder }) {
  const [txt, setTxt] = useState("");
  const n = leerCosto(txt), valido = n !== null && !Number.isNaN(n);
  const guardar = () => { if (valido) onResponder(c.id, n); };
  const j = JUEGOS.find(x => x.id === juegoDe(c));
  return (
    <div data-t="fila-costo" style={{ display: "flex", gap: 10, padding: "9px 0", borderBottom: "1px solid #1c1c1c" }}>
      <div style={{ width: 52, height: 72, flex: "none", borderRadius: 5, overflow: "hidden", background: "#000" }}>{c.image && <img src={c.image} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}</div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ ...cv, fontSize: 17, fontWeight: 700, color: "#fff", lineHeight: 1.1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</div>
        <div style={{ ...f, fontSize: 10, color: "#777", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{j ? j.emoji + " " : ""}{c.codigo || c.number || ""}{c.varianteEtiqueta ? ` · ${c.varianteEtiqueta}` : ""} · {c.carpeta}</div>
        <div style={{ ...f, fontSize: 10, color: "#5c9cff" }}>{c.tcgMarket != null ? `mercado ${fmtUSD(c.tcgMarket)}` : "sin precio de referencia"}</div>
        <div style={{ display: "flex", gap: 5, alignItems: "center", marginTop: 2 }}>
          <input data-t="costo-input" type="text" inputMode="decimal" value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === "Enter") guardar(); }} placeholder="US$"
            style={{ width: 64, background: "#161616", border: `1px solid ${txt && !valido ? "#a33" : "#2c2c2c"}`, borderRadius: 7, padding: "6px 8px", color: "#fff", ...f, fontSize: 13 }} />
          <button data-t="costo-guardar" disabled={!valido} onClick={guardar} style={{ background: valido ? "#2e7d52" : "#1c1c1c", border: "none", borderRadius: 7, padding: "6px 10px", color: valido ? "#fff" : "#555", ...f, fontSize: 12, cursor: valido ? "pointer" : "default" }}>✓</button>
          <button data-t="costo-cero" onClick={() => onResponder(c.id, 0)} title="regalo o no recuerdo" style={{ background: "transparent", border: "1px dashed #444", borderRadius: 7, padding: "5px 8px", color: "#999", ...f, fontSize: 11, cursor: "pointer" }}>0</button>
          <button data-t="costo-saltar" onClick={() => onResponder(c.id, null)} style={{ background: "transparent", border: "none", color: "#777", ...f, fontSize: 11, cursor: "pointer", padding: "5px 4px" }}>saltar</button>
        </div>
      </div>
    </div>);
}

export default function CostosPendientes({ filas, onResponder, onCerrar }) {
  const orden = [...filas].sort((a, b) => juegoDe(a).localeCompare(juegoDe(b)) || String(a.carpeta).localeCompare(String(b.carpeta)) || String(a.name).localeCompare(String(b.name)));
  return (
    <div data-t="costos-pendientes" style={{ position: "absolute", inset: 0, zIndex: 700, background: "#0a0a0a", display: "flex", flexDirection: "column" }}>
      <div style={{ width: "100%", maxWidth:"var(--ancho-modulo,600px)", margin: "0 auto", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid #1f1f1f" }}>
          <button onClick={onCerrar} style={{ background: "transparent", border: "none", color: "#888", ...f, fontSize: 12, cursor: "pointer", padding: 0 }}>← volver</button>
          <div style={{ flex: 1, ...cv, fontSize: 21, fontWeight: 700, color: "#fff", textAlign: "center" }}>💲 costos pendientes · {filas.length}</div>
          <span style={{ width: 44 }} />
        </div>
        <div style={{ flex: "none", padding: "8px 16px 0", ...f, fontSize: 10, color: "#777", lineHeight: 1.4 }}>A cuánto conseguiste cada una, en dólares. Se pregunta una sola vez: con un valor, con 0 (regalo / no recuerdo) o saltándola, no vuelve a salir. Después se edita en la ficha.</div>
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "4px 16px 16px" }}>
          {orden.length ? orden.map(c => <Fila key={c.id} c={c} onResponder={onResponder} />) : <div style={{ ...f, fontSize: 13, color: "#8fe0a8", textAlign: "center", padding: "40px 0" }}>Todas las cartas tienen su costo. ✓</div>}
        </div>
      </div>
    </div>);
}
