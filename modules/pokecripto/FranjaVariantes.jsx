// Franja de variantes ÚNICA de Pokécripto (unificación 8-dic-2026): se ve y se usa igual en Pokémon, Yu-Gi-Oh! y Digimon.
// Cada fila: casilla «la tengo» (se pueden marcar varias), la variante (tocarla la selecciona: cambia la imagen, el precio, las métricas y el
// gráfico de la ficha) y su precio. Solo presenta: quien la usa decide qué pasa al marcar (cada juego guarda sus filas a su manera).
import { multiploSobreBase } from "./lib/variantes-comunes.mjs";

const fmtUSD = n => "$" + parseFloat(n || 0).toFixed(2);   // (copia local: este archivo no importa PokecriptoPage para evitar importaciones circulares)
const f = { fontFamily: "'DM Sans',sans-serif" }, cv = { fontFamily: "'Caveat',cursive" };
const lbl = { ...f, fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 1, textTransform: "uppercase" };

// Insignia de variante: llena si la tienes, con borde si existe y no la tienes (misma en las tarjetas de los tres juegos).
export function Insignia({ v, tengo, px = 9 }) {
  return <span data-t="insignia" data-tengo={tengo ? "1" : "0"} title={v.etiqueta + (v.market != null ? ` · ${fmtUSD(v.market)}` : "")}
    style={{ ...f, fontSize: px, lineHeight: 1.15, padding: "1px 4px", borderRadius: 6, whiteSpace: "nowrap", background: tengo ? v.color : "transparent", color: tengo ? "#111" : v.color, border: `1px solid ${v.color}`, fontWeight: tengo ? 700 : 500 }}>{v.icono} {v.corta}</span>;
}

// vs: variantes en el formato común ({key, icono, color, etiqueta, market, esSello, …}); selKey: la seleccionada (o null);
// tiene(key) → boolean; onSel(v); onToggle(v); `nota`: línea opcional al pie.
export function FranjaVariantes({ vs, selKey, onSel, tiene, onToggle, nota }) {
  if (!vs || !vs.length) return null;
  const precios = vs.map(v => v.market).filter(p => p != null);
  const min = precios.length ? Math.min(...precios) : null, max = precios.length ? Math.max(...precios) : null;
  return (
    <div data-t="franja-variantes" style={{ flex: "none" }}>
      <div style={{ ...lbl, marginBottom: 4 }}>variantes · {vs.length}{min != null && max !== min ? ` · ${fmtUSD(min)} a ${fmtUSD(max)}` : ""}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {vs.map(x => {
          const on = selKey === x.key, mia = !!tiene(x.key), m = multiploSobreBase(x, vs);
          return (
            <div key={x.key + (x.grupoSello || "")} data-t="variante" data-key={x.key} data-tengo={mia ? "1" : "0"} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 9, background: on ? "#1d1d1d" : "#151515", border: `1px solid ${on ? x.color : "#1f1f1f"}` }}>
              <button data-t="var-tengo" title={mia ? "la tengo: tocar para marcar que no" : "marcar que la tengo"} onClick={() => onToggle(x)}
                style={{ flex: "none", width: 22, height: 22, borderRadius: 6, border: `1.5px solid ${mia ? "#2e7d52" : "#555"}`, background: mia ? "#2e7d52" : "transparent", color: "#fff", fontSize: 12, cursor: "pointer", padding: 0 }}>{mia ? "✓" : ""}</button>
              <button data-t="var-sel" onClick={() => onSel(x)} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, background: "transparent", border: "none", cursor: "pointer", padding: 0, textAlign: "left" }}>
                <span style={{ ...f, fontSize: 11, color: x.color, fontWeight: 700 }}>{x.icono}</span>
                <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
                  <span style={{ ...f, fontSize: 11, color: "#ddd", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.etiqueta}</span>
                  {x.grupoSello && <span style={{ ...f, fontSize: 9, color: "#666", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.grupoSello}</span>}
                </span>
                {x.esSello && m != null && m >= 1.5 && <span style={{ ...f, fontSize: 9, color: "#e6c229" }}>×{m}</span>}
              </button>
              <span style={{ ...cv, fontSize: 15, fontWeight: 700, color: x.market != null ? "#5c9cff" : "#555" }}>{x.market != null ? fmtUSD(x.market) : "—"}</span>
            </div>);
        })}
      </div>
      {nota && <div style={{ ...f, fontSize: 8, color: "#444", marginTop: 4 }}>{nota}</div>}
    </div>);
}
