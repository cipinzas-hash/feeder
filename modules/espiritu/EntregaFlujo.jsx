// Entrega de turno: 5 pantallas, un gesto por respuesta, saltar siempre disponible (issue #54).
// Sin veredictos: sin colores buenos/malos, sin rachas, sin metas. Lo respondido se guarda al instante.
// Modelo y reglas en entregaModel.js (puro, con prueba en tests/entrega-turno.mjs).
import {
  PASOS, ESCALAS, SUENO_HORAS, COMIDA, AGUA, HORA_TOMA, NIVELES_CONSUMO, TIPOS_IMPULSO,
  conRespuesta, cerrarEntrega, alternar, cicloConsumo, alternarLista, configDe,
  agregarItemConfig, quitarItemConfig,
} from "./entregaModel.js";
const { useState } = React;

const F = "'DM Sans',sans-serif";
const C = "'Caveat',cursive";
const chip = (on, extra) => ({
  fontFamily: F, fontSize: 13, padding: "8px 13px", borderRadius: 14, cursor: "pointer",
  border: "1.5px " + (on ? "solid #111" : "dashed #ccc"), background: on ? "#111" : "transparent",
  color: on ? "#fff" : "#666", ...extra,
});
const rotulo = { fontFamily: F, fontSize: 11, color: "#999", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 6 };
const ayuda = { fontFamily: F, fontSize: 11, color: "#aaa", marginBottom: 12, lineHeight: 1.4 };
const AYUDAS = {
  cuerpo: "Reserva (energía, sueño) y exigencia (carga) por separado. Sin juicio: es una foto del día.",
  comida: "Describe el día, no lo califica.",
  toma: "Marca solo lo que ocurrió. Avanzar sin marcar = nada de esto; «saltar» = sin dato.",
  hoy: "Lo que pasó hoy. Sirve para ubicar el día cuando lo recuerdes después.",
  bitacora: "Libre y opcional. Lo que quieras guardar del día, tal cual sale.",
};
const TITULOS = { cuerpo: "cómo estuvo el día", comida: "comida y agua", toma: "toma y consumo", hoy: "hoy hubo", bitacora: "bitácora" };

function Fila({ children, estilo }) { return <div style={{ display: "flex", flexWrap: "wrap", gap: 8, ...estilo }}>{children}</div>; }

// Lista de chips editable: toca para marcar; en modo edición muestra × y un campo para agregar.
function ChipsLista({ items, editando, onQuitar, onAgregar, hijo, vacio }) {
  const [nuevo, setNuevo] = useState("");
  const agregar = () => { if (nuevo.trim()) { onAgregar(nuevo); setNuevo(""); } };
  return (
    <>
      <Fila>
        {items.map(it => (
          <span key={it.id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {hijo(it)}
            {editando && <button onClick={() => onQuitar(it.id)} aria-label={"quitar " + it.label}
              style={{ background: "transparent", border: "none", color: "#c00", fontSize: 16, cursor: "pointer", padding: 0 }}>×</button>}
          </span>
        ))}
        {items.length === 0 && !editando && <span style={{ fontFamily: F, fontSize: 12, color: "#bbb" }}>{vacio}</span>}
      </Fila>
      {(editando || items.length === 0) && (
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <input value={nuevo} onChange={e => setNuevo(e.target.value)} onKeyDown={e => { if (e.key === "Enter") agregar(); }}
            placeholder="+ agregar a la lista"
            style={{ flex: 1, border: "none", borderBottom: "1.5px solid #111", background: "transparent", fontFamily: C, fontSize: 17, outline: "none", padding: "4px 2px" }} />
          <button onClick={agregar} style={chip(false)}>agregar</button>
        </div>
      )}
    </>
  );
}

function EntregaFlujo({ dk, day, updateDay, estado, saveEstado, humors, citasAgenda, ejercicioAuto, onListo, onCambiarDia, etiquetaDia }) {
  const [i, setI] = useState(0);
  const [ent, setEnt] = useState(() => day.entrega || {});
  const [editando, setEditando] = useState(false);
  const cfg = configDe(estado);
  const paso = PASOS[i];

  // Escribe la entrega completa (un solo objeto por día) y el estado local a la vez.
  const guardar = e => { setEnt(e); updateDay(dk, { entrega: e }); };
  const patch = p => guardar({ ...ent, ...p });
  const hoy = ent.hoy || {};
  const setHoy = p => patch({ hoy: { ...hoy, ...p } });
  const nivelEscala = (id, v) => updateDay(dk, { [id]: (day[id] || 0) === v ? 0 : v });

  const avanzar = marcar => {
    const e = marcar ? conRespuesta(ent, paso, paso === "hoy" ? { hoy: { ...hoy, ejercicio: hoy.ejercicio ?? !!ejercicioAuto } } : {}) : ent;
    if (i === PASOS.length - 1) { guardar(cerrarEntrega(e)); onListo && onListo(); return; }
    if (e !== ent) guardar(e);
    setI(i + 1);
  };

  return (
    <div style={{ padding: "4px 2px 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <div style={{ fontFamily: C, fontSize: 24, fontWeight: 700, color: "#111" }}>{TITULOS[paso]}</div>
        <button onClick={onCambiarDia} style={{ fontFamily: F, fontSize: 11, color: "#888", background: "transparent", border: "none", cursor: "pointer" }}>{etiquetaDia} 📅</button>
      </div>
      <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
        {PASOS.map((p, k) => <span key={p} style={{ flex: 1, height: 3, borderRadius: 2, background: k <= i ? "#111" : "#e5e5e5" }} />)}
      </div>
      <div style={ayuda}>{AYUDAS[paso]}</div>

      {paso === "cuerpo" && (
        <div>
          {ESCALAS.map(s => (
            <div key={s.id} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontFamily: F, fontSize: 12, color: "#555", width: 104, flex: "none" }}>{s.icon} {s.label}</span>
                <div style={{ display: "flex", gap: 6, flex: 1 }}>
                  {[1, 2, 3, 4, 5].map(v => (
                    <button key={v} onClick={() => nivelEscala(s.id, v)}
                      style={{ ...chip((day[s.id] || 0) === v), flex: 1, padding: "9px 0", fontFamily: C, fontSize: 20, fontWeight: 700 }}>{v}</button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: F, fontSize: 10, color: "#bbb", margin: "2px 0 0 112px" }}>
                <span>{s.de}</span><span>{s.a}</span>
              </div>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <span style={{ fontFamily: F, fontSize: 12, color: "#555", width: 104, flex: "none" }}>😴 sueño (h)</span>
            <div style={{ display: "flex", gap: 5, flex: 1 }}>
              {SUENO_HORAS.map(h => (
                <button key={h} onClick={() => updateDay(dk, { sleep: (day.sleep || 0) === h ? 0 : h })}
                  style={{ ...chip((day.sleep || 0) === h), flex: 1, padding: "9px 0", fontFamily: C, fontSize: 18, fontWeight: 700 }}>{h}</button>
              ))}
            </div>
          </div>
          {(day.animo || 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={rotulo}>qué sentiste (opcional)</div>
              <Fila>
                {humors.map(h => {
                  const act = (day.humors || []).includes(h.id);
                  return <button key={h.id} onClick={() => updateDay(dk, { humors: alternarLista(day.humors, h.id) })} style={chip(act, { padding: "6px 10px" })}>{h.emoji} {h.label}</button>;
                })}
              </Fila>
            </div>
          )}
        </div>
      )}

      {paso === "comida" && (
        <div>
          <div style={rotulo}>comida</div>
          <Fila estilo={{ marginBottom: 16 }}>
            {COMIDA.map(o => <button key={o.id} onClick={() => patch({ comida: ent.comida === o.id ? null : o.id })} style={chip(ent.comida === o.id, { flex: 1, padding: "14px 0", fontSize: 15 })}>{o.label}</button>)}
          </Fila>
          <div style={rotulo}>agua</div>
          <Fila>
            {AGUA.map(o => <button key={o.id} onClick={() => patch({ agua: ent.agua === o.id ? null : o.id })} style={chip(ent.agua === o.id, { flex: 1, padding: "14px 0", fontSize: 15 })}>{o.label}</button>)}
          </Fila>
        </div>
      )}

      {paso === "toma" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={rotulo}>tratamiento</div>
            <button onClick={() => setEditando(!editando)} style={{ fontFamily: F, fontSize: 11, color: "#888", background: "transparent", border: "none", cursor: "pointer" }}>{editando ? "listo" : "✎ editar listas"}</button>
          </div>
          <ChipsLista items={cfg.toma} editando={editando} vacio="Arma tu lista una sola vez (queda solo en tu app)."
            onQuitar={id => saveEstado(quitarItemConfig(estado, "toma", id))} onAgregar={t => saveEstado(agregarItemConfig(estado, "toma", t))}
            hijo={it => <button onClick={() => patch({ toma: alternar(ent.toma, it.id) })} style={chip(!!(ent.toma || {})[it.id])}>{it.label}</button>} />
          {Object.keys(ent.toma || {}).length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={rotulo}>hora de la toma (opcional)</div>
              <Fila>{HORA_TOMA.map(h => <button key={h.id} onClick={() => patch({ tomaHora: ent.tomaHora === h.id ? null : h.id })} style={chip(ent.tomaHora === h.id, { padding: "6px 12px" })}>{h.label}</button>)}</Fila>
            </div>
          )}
          <div style={{ ...rotulo, marginTop: 16 }}>consumo · toca: 1 → más de 1 → nada</div>
          <ChipsLista items={cfg.consumo} editando={editando} vacio="Arma tu lista una sola vez (queda solo en tu app)."
            onQuitar={id => saveEstado(quitarItemConfig(estado, "consumo", id))} onAgregar={t => saveEstado(agregarItemConfig(estado, "consumo", t))}
            hijo={it => {
              const n = (ent.consumo || {})[it.id] || 0;
              return <button onClick={() => patch({ consumo: cicloConsumo(ent.consumo, it.id) })} style={chip(n > 0)}>{it.label}{n > 0 ? " · " + NIVELES_CONSUMO.find(x => x.id === n).label : ""}</button>;
            }} />
          <div style={{ marginTop: 16 }}>
            <button onClick={() => patch({ raroAbierto: !ent.raroAbierto })} style={chip(!!ent.raroAbierto || (ent.raro || []).length > 0)}>
              algo raro{(ent.raro || []).length > 0 ? " · " + ent.raro.length : ""}
            </button>
            {(ent.raroAbierto || (ent.raro || []).length > 0) && (
              <div style={{ marginTop: 8 }}>
                <div style={ayuda}>Cualquier sensación fuera de lo habitual tras las dosis. Es un registro, no una alerta: si algo es fuerte o te preocupa, se consulta en el momento.</div>
                <ChipsLista items={cfg.efectos} editando={editando} vacio=""
                  onQuitar={id => saveEstado(quitarItemConfig(estado, "efectos", id))} onAgregar={t => saveEstado(agregarItemConfig(estado, "efectos", t))}
                  hijo={it => <button onClick={() => patch({ raro: alternarLista(ent.raro, it.id) })} style={chip((ent.raro || []).includes(it.id), { padding: "6px 10px" })}>{it.label}</button>} />
                <input value={ent.raroTexto || ""} onChange={e => patch({ raroTexto: e.target.value })} placeholder="otro (una línea)"
                  style={{ width: "100%", boxSizing: "border-box", marginTop: 8, border: "none", borderBottom: "1.5px solid #ddd", background: "transparent", fontFamily: C, fontSize: 17, outline: "none", padding: "4px 2px" }} />
              </div>
            )}
          </div>
        </div>
      )}

      {paso === "hoy" && (
        <div>
          <Fila>
            <button onClick={() => setHoy({ ejercicio: !(hoy.ejercicio ?? !!ejercicioAuto) })} style={chip(hoy.ejercicio ?? !!ejercicioAuto)}>🏋️ ejercicio</button>
            <button onClick={() => setHoy({ cartas: !hoy.cartas })} style={chip(!!hoy.cartas)}>🃏 compré cartas</button>
            <button onClick={() => setHoy({ amigos: !hoy.amigos })} style={chip(!!hoy.amigos)}>👥 vi amigos</button>
            <button onClick={() => setHoy({ propio: !hoy.propio })} style={chip(!!hoy.propio)}>✍️ avancé lo mío</button>
            <button onClick={() => setHoy({ impulsivo: (hoy.impulsivo || 0) >= 2 ? 0 : (hoy.impulsivo || 0) + 1 })} style={chip((hoy.impulsivo || 0) > 0)}>
              ⚡ algo impulsivo{hoy.impulsivo ? " · " + (hoy.impulsivo >= 2 ? "más de 1" : "1") : ""}
            </button>
          </Fila>
          {(hoy.impulsivo || 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={ayuda}>Algo que hiciste sin planearlo y que, en frío, no habrías hecho. Tipo (opcional):</div>
              <Fila>{TIPOS_IMPULSO.map(t => <button key={t.id} onClick={() => setHoy({ impulsivoTipo: alternarLista(hoy.impulsivoTipo, t.id) })} style={chip((hoy.impulsivoTipo || []).includes(t.id), { padding: "6px 10px" })}>{t.label}</button>)}</Fila>
            </div>
          )}
          <div style={{ ...rotulo, marginTop: 16 }}>citas</div>
          <Fila>
            {citasAgenda.map(c => (
              <button key={c.id} onClick={() => setHoy({ citas: alternarLista(hoy.citas, c.id) })} style={chip((hoy.citas || []).includes(c.id))}>
                {c.icono || "📌"} {c.hora ? c.hora + " " : ""}{c.texto}{(hoy.citas || []).includes(c.id) ? " · se hizo" : ""}
              </button>
            ))}
            <button onClick={() => setHoy({ citaOtra: !hoy.citaOtra })} style={chip(!!hoy.citaOtra)}>{citasAgenda.length ? "+ otra cita" : "hubo cita"}</button>
          </Fila>
        </div>
      )}

      {paso === "bitacora" && (
        <div>
          <textarea value={ent.bitacora || ""} onChange={e => patch({ bitacora: e.target.value })} rows={7}
            placeholder="¿qué pasó hoy? lo dicho, dónde estabas, qué sentiste…"
            style={{ width: "100%", boxSizing: "border-box", border: "1.5px solid #e0e0e0", borderRadius: 10, padding: "10px 12px", fontSize: 18, fontFamily: C, outline: "none", background: "#fafafa", resize: "none", color: "#111", lineHeight: 1.6 }} />
          <div style={{ marginTop: 8 }}>
            <button onClick={() => patch({ fragmento: !ent.fragmento })} style={chip(!!ent.fragmento)}>📖 posible fragmento</button>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 18, alignItems: "center" }}>
        {i > 0 && <button onClick={() => setI(i - 1)} style={chip(false, { padding: "10px 14px" })}>‹</button>}
        <button onClick={() => avanzar(false)} style={{ ...chip(false), marginLeft: "auto" }}>saltar</button>
        <button onClick={() => avanzar(paso === "bitacora" ? !!(ent.bitacora || "").trim() : true)} style={chip(true, { padding: "10px 22px", fontSize: 14 })}>
          {i === PASOS.length - 1 ? "terminar ✓" : "siguiente →"}
        </button>
      </div>
    </div>
  );
}

export default EntregaFlujo;
