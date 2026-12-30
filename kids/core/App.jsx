import Hoy from "./Hoy.jsx";
const { useState, useEffect } = React;
const WORKER = "https://angst-sync.angst-66394c52.workers.dev";
const TOKEN = "kids-token";
const leer = () => { try { return localStorage.getItem(TOKEN); } catch (e) { return null; } };
const guardarToken = t => { try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch (e) { /* sin almacenamiento */ } };
const caja = { fontFamily: "'DM Sans',sans-serif", fontSize: 18, padding: "14px 16px", border: "2px dashed #111", borderRadius: 12, width: "100%", boxSizing: "border-box", background: "#fff", color: "#111" };
const titulo = { fontFamily: "'Caveat',cursive", fontSize: 40, fontWeight: 700, textAlign: "center" };

function Ingreso({ onListo }) {
  const [usuario, setUsuario] = useState("");
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");
  async function entrar() {
    setMsg("entrando…");
    try {
      const r = await fetch(WORKER + "/kids/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ usuario, pin }) });
      const d = await r.json();
      if (d.token) { guardarToken(d.token); onListo(d.token); return; }
      setPin("");
      setMsg(d.error === "bloqueado" ? "Muchos intentos. Espera 10 minutos." : r.status === 401 ? "Nombre o PIN incorrecto." : "Intenta otra vez.");
    } catch (e) { setMsg("No hay internet."); }
  }
  return (
    <>
      <div style={titulo}>Angst Kids</div>
      <input style={caja} placeholder="tu nombre" autoCapitalize="none" value={usuario} onChange={e => setUsuario(e.target.value.toLowerCase().replace(/[^a-z]/g, ""))} />
      <input style={caja} placeholder="tu PIN" type="password" inputMode="numeric" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} />
      <button style={{ ...caja, background: "#111", color: "#fff" }} disabled={!usuario || pin.length !== 6} onClick={entrar}>entrar</button>
      <div role="status" style={{ textAlign: "center", minHeight: 24 }}>{msg}</div>
    </>
  );
}

const SEMANA = "kids-semana";
const copia = () => { try { return JSON.parse(localStorage.getItem(SEMANA)); } catch (e) { return null; } };
const nombreDia = f => new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(f + "T12:00:00Z"));

function Semana({ datos }) {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
  const porDia = {};
  for (const e of datos.eventos) if (e.date >= hoy) (porDia[e.date] = porDia[e.date] || []).push(e);
  const dias = Object.keys(porDia).sort().slice(0, 7);
  if (!dias.length) return <div style={caja}>No hay nada anotado.</div>;
  return dias.map(d => (
    <section key={d} style={caja}>
      <b style={{ textTransform: "capitalize" }}>{d === hoy ? "Hoy" : nombreDia(d)}</b>
      {porDia[d].map(e => (
        <div key={e.key} style={{ marginTop: 6 }}>
          {e.kind === "marcador" ? "🚨 " : ""}{e.allDay ? "" : `${String(e.h).padStart(2, "0")}:${String(e.m).padStart(2, "0")} · `}{e.summary}
        </div>
      ))}
    </section>
  ));
}

export default function KidsApp() {
  const [token, setToken] = useState(leer);
  const [datos, setDatos] = useState(copia);
  const [estado, setEstado] = useState("cargando tu semana…");
  const salir = () => { guardarToken(null); try { localStorage.removeItem(SEMANA); } catch (e) { /* nada */ } setDatos(null); setToken(null); };
  useEffect(() => {
    if (!token) return;
    fetch(WORKER + "/kids/archivo?path=semana.json", { headers: { "X-Angst-Auth": token } })
      .then(async r => {
        if (r.status === 401) return salir();
        if (!r.ok) throw new Error();
        const d = await r.json();
        if (!d.eventos) return setEstado("Tu semana todavía no está lista.");
        setDatos(d); setEstado("");
        try { localStorage.setItem(SEMANA, JSON.stringify(d)); } catch (e) { /* nada */ }
      })
      .catch(() => setEstado("Sin internet: esto es lo último que llegó."));
  }, [token]);
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: 20, display: "flex", flexDirection: "column", gap: 14, fontFamily: "'DM Sans',sans-serif", color: "#111" }}>
      {!token ? <Ingreso onListo={setToken} /> : (
        <>
          <Hoy token={token} worker={WORKER} />
          <div style={titulo}>Mi semana</div>
          {estado && <div style={{ textAlign: "center" }}>{estado}</div>}
          {datos && <Semana datos={datos} />}
          <button style={{ ...caja, fontSize: 14 }} onClick={salir}>salir</button>
        </>
      )}
    </main>
  );
}
