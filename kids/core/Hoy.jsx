import Entrega from "./Entrega.jsx";
const { useState, useEffect } = React;
const caja = { fontFamily: "'DM Sans',sans-serif", fontSize: 17, padding: "12px 14px", border: "2px dashed #111", borderRadius: 12, background: "#fff", color: "#111" };
const fecha = atras => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date(Date.now() - atras * 86400000));
const guardado = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const guardar = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) { /* nada */ } };

export default function Hoy({ token, worker }) {
  const hoy = fecha(0), ayer = fecha(1);
  const [s, setS] = useState(null);
  const [abierta, setAbierta] = useState(false);
  const [aviso, setAviso] = useState("");
  const pedir = async path => { const r = await fetch(`${worker}/kids/archivo?path=${path}`, { headers: { "X-Angst-Auth": token } }); if (!r.ok) throw new Error(); const d = await r.json(); return d.found === false ? null : d; };
  const enviar = async (path, payload) => { const r = await fetch(`${worker}/kids/archivo`, { method: "POST", headers: { "Content-Type": "application/json", "X-Angst-Auth": token }, body: JSON.stringify({ path, payload }) }); return r.ok; };

  useEffect(() => { (async () => {
    // Lo que quedó sin enviar (sin internet) sale primero.
    const cola = guardado("kids-pendiente");
    try { if (cola && (![hoy, ayer].includes(cola.fecha) || await enviar(`dias/${cola.fecha}.json`, cola.dia))) guardar("kids-pendiente", null); } catch (e) { /* queda en cola */ }
    try {
      const [dia, previo, revision, config] = await Promise.all([pedir(`dias/${hoy}.json`), pedir(`dias/${ayer}.json`), pedir(`revision/${hoy}.json`), pedir("config.json")]);
      setS({ dia, previo, revision, config });
    } catch (e) { setS({ dia: cola && cola.fecha === hoy ? cola.dia : null }); setAviso("Sin internet."); }
  })(); }, []);

  async function entregar(d) {
    guardar("kids-pendiente", { fecha: hoy, dia: d });
    setS(x => ({ ...x, dia: d })); setAbierta(false);
    try { if (!(await enviar(`dias/${hoy}.json`, d))) throw new Error(); guardar("kids-pendiente", null); setAviso("Entregado."); }
    catch (e) { setAviso("Guardado aquí. Se envía cuando vuelvas con internet."); }
  }

  if (!s) return <div style={caja}>cargando…</div>;
  const { dia, previo, revision, config } = s;
  if (abierta) return <Entrega hoy={hoy} ayer={ayer} remedio={!!(config && config.remedio)} inicial={dia || { ultimoBano: previo && previo.ultimoBano }} onGuardar={entregar} />;
  const lados = [["comida", dia && (dia.comidas || []).length >= 3], ["sueño", dia && dia.sueno === "bien"], ["ejercicio", false]];
  return (
    <>
      {previo && previo.manana && <div style={caja}>📌 {previo.manana}</div>}
      <div style={{ ...caja, display: "flex", justifyContent: "space-around" }}>{lados.map(([n, ok]) => <span key={n}>{ok ? "▲" : "△"} {n}</span>)}</div>
      {dia && dia.cama && dia.orden && <div style={caja}>{revision && revision.orden ? "✅ listo para pantallas" : "⏳ pendiente de papá"}</div>}
      <button style={{ ...caja, background: "#111", color: "#fff" }} onClick={() => setAbierta(true)}>{dia ? "cambiar mi entrega" : "mi entrega"}</button>
      {aviso && <div style={{ textAlign: "center" }}>{aviso}</div>}
      <div style={{ textAlign: "center", fontWeight: 700 }}>Si te sientes muy mal, avisa ahora a un adulto.</div>
    </>
  );
}
