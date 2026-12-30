import { PorAtender } from "./ManagerKids.jsx";
const { useState } = React;
const WORKER = "https://angst-sync.angst-66394c52.workers.dev";
const CLAVE = "angst-simkl-auth-v1";
const campo = { fontFamily: "'DM Sans',sans-serif", fontSize: 16, padding: "10px 12px", border: "2px dashed #111", borderRadius: 8, width: "100%", boxSizing: "border-box" };

export default function ManagerPage() {
  const [usuario, setUsuario] = useState("");
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  async function guardar() {
    let clave = localStorage.getItem(CLAVE);
    if (!clave) { clave = window.prompt("Clave de Angst"); if (!clave) return; localStorage.setItem(CLAVE, clave); }
    setMsg("guardando…");
    try {
      const r = await fetch(WORKER + "/kids/admin/usuario", { method: "POST", headers: { "Content-Type": "application/json", "X-Angst-Auth": clave }, body: JSON.stringify({ usuario, pin }) });
      const d = await r.json();
      if (r.status === 401) localStorage.removeItem(CLAVE);
      setMsg(r.ok ? "✓ PIN guardado para " + usuario : d.error);
      if (r.ok) setPin("");
    } catch (e) { setMsg("sin conexión"); }
  }
  return (
    <div style={{ maxWidth: 420, margin: "0 auto", padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <PorAtender />
      <div style={{ fontFamily: "'Caveat',cursive", fontSize: 26, fontWeight: 700 }}>👪 usuarios y PIN</div>
      <input style={campo} placeholder="usuario (solo letras)" autoCapitalize="none" value={usuario} onChange={e => setUsuario(e.target.value.toLowerCase().replace(/[^a-z]/g, ""))} />
      <input style={campo} placeholder="PIN de 6 dígitos" type="password" inputMode="numeric" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} />
      <button style={{ ...campo, background: "#111", color: "#fff", cursor: "pointer" }} disabled={usuario.length < 2 || pin.length !== 6} onClick={guardar}>crear o cambiar PIN</button>
      <div role="status" style={{ minHeight: 20 }}>{msg}</div>
    </div>
  );
}
