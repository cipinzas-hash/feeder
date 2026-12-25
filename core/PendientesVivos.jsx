// "No olvidar" y "en curso": listas que persisten hasta cerrarlas (issue #54).
// Viven en el dashboard de Semana, que es lo que se mira en los días bajos. Un ítem cerrado conserva
// su fecha de cierre (queda como registro de lo resuelto). Sin contadores de atraso ni colores de alarma.
// Modelo y persistencia: modules/espiritu/entregaModel.js (clave entregaEstado).
import { pendientesDe, abiertos, sesionCfg, alertaAseoCfg } from "../modules/espiritu/entregaModel.js";

const F = "'DM Sans',sans-serif";
const BLOQUES = [{ tipo: "noOlvidar", titulo: "no olvidar", icono: "📌" }, { tipo: "enCurso", titulo: "en curso", icono: "🔄" }];
const corta = k => { const [, m, d] = String(k).split("-").map(Number); return d + "/" + m; };

function Bloque({ tipo, titulo, icono, lista, onPendiente }) {
  const [texto, setTexto] = React.useState("");
  const [verCerrados, setVerCerrados] = React.useState(false);
  const abiertosL = abiertos(lista);
  const cerrados = lista.filter(x => x.cerrado);
  const agregar = () => { if (texto.trim()) { onPendiente("agregar", tipo, texto); setTexto(""); } };
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="dash-sec">{icono} {titulo}{abiertosL.length ? " · " + abiertosL.length : ""}</div>
      {abiertosL.map(x => (
        <div key={x.id} style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "4px 0" }}>
          <button onClick={() => onPendiente("cerrar", tipo, x.id)} aria-label="cerrar" title="cerrar"
            style={{ flex: "none", width: 22, height: 22, borderRadius: "50%", border: "1.5px solid #777", background: "transparent", color: "#aaa", cursor: "pointer", fontSize: 12, lineHeight: 1, padding: 0 }}>○</button>
          <span style={{ flex: 1, fontFamily: F, fontSize: 13, color: "#ddd", lineHeight: 1.35 }}>{x.t}</span>
          <button onClick={() => onPendiente("quitar", tipo, x.id)} aria-label="quitar" style={{ flex: "none", background: "transparent", border: "none", color: "#555", fontSize: 15, cursor: "pointer", padding: 0 }}>×</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        <input value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === "Enter") agregar(); }}
          placeholder="+ agregar" style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", borderBottom: "1px solid #444", color: "#fff", fontFamily: F, fontSize: 13, padding: "4px 2px", outline: "none" }} />
        {texto.trim() && <button onClick={agregar} style={{ background: "transparent", border: "1px solid #555", color: "#ddd", borderRadius: 8, fontFamily: F, fontSize: 11, padding: "3px 10px", cursor: "pointer" }}>ok</button>}
      </div>
      {cerrados.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <button onClick={() => setVerCerrados(!verCerrados)} style={{ background: "transparent", border: "none", color: "#777", fontFamily: F, fontSize: 11, cursor: "pointer", padding: 0 }}>
            resueltos · {cerrados.length} {verCerrados ? "▴" : "▾"}
          </button>
          {verCerrados && cerrados.slice().reverse().map(x => (
            <div key={x.id} style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "2px 0", opacity: 0.6 }}>
              <span style={{ flex: 1, fontFamily: F, fontSize: 12, color: "#aaa", textDecoration: "line-through" }}>{x.t}</span>
              <span style={{ fontFamily: F, fontSize: 10, color: "#777" }}>{corta(x.cerrado)}</span>
              <button onClick={() => onPendiente("reabrir", tipo, x.id)} aria-label="reabrir" style={{ background: "transparent", border: "none", color: "#888", fontSize: 13, cursor: "pointer", padding: 0 }}>↺</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PendientesVivos({ estado, onPendiente }) {
  const p = pendientesDe(estado);
  return <div>{BLOQUES.map(b => <Bloque key={b.tipo} {...b} lista={p[b.tipo]} onPendiente={onPendiente} />)}</div>;
}

// Ajustes de avisos (todo dentro de entregaEstado.config; 0 apaga): minutos seguidos antes del aviso de uso y
// días que disparan las alertas de aseo.
export function AjustesAvisos({ estado, onAjuste }) {
  const a = alertaAseoCfg(estado);
  const fila = (clave, rotulo, valor) => (
    <label key={clave} style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: F, fontSize: 12, color: "#aaa", padding: "2px 0" }}>
      <span style={{ flex: 1 }}>{rotulo}</span>
      <input type="number" min="0" value={valor} onChange={e => onAjuste(clave, e.target.value)}
        style={{ width: 54, background: "transparent", border: "1px solid #444", color: "#fff", borderRadius: 6, fontFamily: F, fontSize: 12, padding: "3px 6px" }} />
    </label>
  );
  return (
    <div style={{ marginTop: 8 }}>
      <div className="dash-sec">⚙︎ avisos (0 = apagado)</div>
      {fila("sesionMin", "minutos seguidos en Angst", sesionCfg(estado))}
      {fila("mugreDias", "días en la mugre", a.mugreDias)}
      {fila("profundoDias", "días sin aseo profundo", a.profundoDias)}
    </div>
  );
}

export default PendientesVivos;
