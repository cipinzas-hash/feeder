import { pendientes } from "./atencion.mjs";
const { useState, useEffect } = React;
const WORKER = "https://angst-sync.angst-66394c52.workers.dev";
const clave = () => { try { return localStorage.getItem("angst-simkl-auth-v1"); } catch (e) { return null; } };
const hoyChile = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
const fila = { border: "2px dashed #111", borderRadius: 8, padding: "10px 12px", display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", background: "#fff", color: "#111" };

function usePendientes() {
  const [items, setItems] = useState(null);
  const cargar = async () => {
    if (!clave()) return setItems(null);
    try {
      const r = await fetch(WORKER + "/kids/admin/resumen", { headers: { "X-Angst-Auth": clave() } });
      if (r.ok) setItems(pendientes((await r.json()).hijos, hoyChile()));
    } catch (e) { /* sin red: se deja como estaba */ }
  };
  useEffect(() => { cargar(); }, []);
  return [items, cargar];
}

export function Indicador({ onClick }) {
  const [items] = usePendientes();
  if (!items || !items.length) return null;
  return <button onClick={onClick} style={{ ...fila, margin: "8px auto", cursor: "pointer", fontWeight: 700 }}>🔴 {items.length} · kids</button>;
}

export function PorAtender() {
  const [items, cargar] = usePendientes();
  async function resolver(p) {
    await fetch(WORKER + "/kids/admin/revision", { method: "POST", headers: { "Content-Type": "application/json", "X-Angst-Auth": clave() }, body: JSON.stringify({ usuario: p.usuario, fecha: p.fecha, tipo: p.tipo }) });
    cargar();
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontFamily: "'Caveat',cursive", fontSize: 26, fontWeight: 700 }}>por atender</div>
      {!items ? <div>Guarda un PIN o sube con 📤 para conectar.</div> : !items.length ? <div style={fila}>todo al día</div> : items.map(p => (
        <div key={p.usuario + p.tipo} style={fila}>
          <span><b style={{ textTransform: "capitalize" }}>{p.usuario}</b> · {p.texto}</span>
          {p.tipo !== "bano" && <button onClick={() => resolver(p)}>{p.tipo === "orden" ? "aprobar" : "visto"}</button>}
        </div>
      ))}
    </div>
  );
}
