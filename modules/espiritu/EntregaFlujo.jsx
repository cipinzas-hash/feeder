// Entrega de turno: 6 pantallas, un gesto por respuesta, saltar siempre disponible (issues #54 y #56).
// UNA SOLA FUENTE DE DATOS: esta pantalla no guarda copias de lo que ya tiene casa.
//   cuerpo → dayData (energía, concentración, sueño, emociones, workLevel) + animo
//   comida y aseo → dayData.cookingMode / menu / aseoMode (el "Cocina & Aseo" del planner, con sus mismas opciones)
//   toma   → Salud: medicamentos de la persona, la toma del día en ev.tomas (con franja)
//   salud  → Salud: abre el registro de síntomas existente (con "me lo reportó")
//   hoy    → marcas del calendario; citas de Salud (solo lectura); gasto y cartas abren sus formularios del ➕
//   bitácora → dayData.summary (el resumen del día)
// Solo lo que no tiene casa va en dayData[dk].entrega: comida, agua, consumo, efectos, propio, impulsivo, fragmento.
import {
  PASOS, ESCALAS, SUENO_HORAS, CARGA, COMIDA, AGUA, FRANJAS, NIVELES_CONSUMO, TIPOS_IMPULSO, MARCAS_HOY,
  conRespuesta, cerrarEntrega, cicloConsumo, alternarLista, configDe, agregarItemConfig, quitarItemConfig,
} from "./entregaModel.js";
import { medicamentosActivos, tomaDeDia, marcarToma, activeIllness, eventLine } from "../salud/saludModel.js";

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
  comida: "Cómo se resolvió la comida, qué comiste y el aseo: son los mismos del planner (Cocina & Aseo). Lo de abajo describe el día, no lo califica.",
  toma: "La lista sale de Salud. Marca solo lo que ocurrió: avanzar sin marcar = nada de esto; «saltar» = sin dato.",
  salud: "Tú y tu familia, como en Salud. Anota lo que pasó o lo que te reportaron; avanzar sin anotar = nada hoy.",
  hoy: "Lo que pasó hoy. Las marcas son las mismas del calendario.",
  bitacora: "Libre y opcional: es el resumen del día. Lo que quieras guardar, tal cual sale.",
};
const TITULOS = { cuerpo: "cómo estuvo el día", comida: "comida, agua y aseo", toma: "toma y consumo", salud: "salud", hoy: "hoy hubo", bitacora: "bitácora" };

function Fila({ children, estilo }) { return <div style={{ display: "flex", flexWrap: "wrap", gap: 8, ...estilo }}>{children}</div>; }

// Una opción nueva para una lista compartida con el planner (cookingOpts / aseoOpts).
function AgregarOpcion({ onAdd }) {
  const [t, setT] = React.useState("");
  const ok = () => { if (t.trim()) { onAdd(t.trim()); setT(""); } };
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
      <input value={t} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === "Enter") ok(); }} placeholder="+ opción nueva"
        style={{ flex: 1, minWidth: 0, border: "none", borderBottom: "1px solid #ddd", background: "transparent", fontFamily: F, fontSize: 12, outline: "none", padding: "3px 2px" }} />
      {t.trim() && <button onClick={ok} style={chip(false, { padding: "4px 10px", fontSize: 11 })}>ok</button>}
    </div>
  );
}

// Lista de chips editable: toca para marcar; en modo edición muestra × y un campo para agregar.
function ChipsLista({ items, editando, onQuitar, onAgregar, hijo, vacio }) {
  const [nuevo, setNuevo] = React.useState("");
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

function EntregaFlujo({ dk, day, updateDay, estado, saveEstado, humors, kh, saveKh, yoId, calMarks, onMarca, citasDia, ejercicioAuto, abrir, cookingOpts, aseoOpts, onAddOpt, onListo, onCambiarDia, etiquetaDia }) {
  const [i, setI] = React.useState(0);
  const [ent, setEnt] = React.useState(() => day.entrega || {});
  const [editando, setEditando] = React.useState(false);
  const cfg = configDe(estado);
  const paso = PASOS[i];
  const family = (kh && kh.family) || [];
  const events = (kh && kh.events) || [];
  const marcas = (() => { const m = (calMarks || {})[dk]; return Array.isArray(m) ? m : (m ? [m] : []); })();

  // Lo propio de la entrega se escribe como un solo objeto por día; lo demás, en su fuente.
  const guardar = e => { setEnt(e); updateDay(dk, { entrega: e }); };
  const patch = p => guardar({ ...ent, ...p });
  const nivelEscala = (id, v) => updateDay(dk, { [id]: (day[id] || 0) === v ? 0 : v });

  const avanzar = marcar => {
    const e = marcar ? conRespuesta(ent, paso) : ent;
    if (i === PASOS.length - 1) { guardar(cerrarEntrega(e)); onListo && onListo(); return; }
    if (e !== ent) guardar(e);
    setI(i + 1);
  };

  const meds = yoId ? medicamentosActivos(events, yoId, dk) : [];
  const yoNombre = (family.find(p => p.id === yoId) || {}).name || "";
  const wl = day.workLevel || "normal";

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
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <span style={{ fontFamily: F, fontSize: 12, color: "#555", width: 104, flex: "none" }}>🏔️ carga</span>
            <div style={{ display: "flex", gap: 6, flex: 1 }}>
              {CARGA.map(c => (
                <button key={c.k} onClick={() => updateDay(dk, { workLevel: c.k === wl ? "normal" : c.k })} aria-label={c.k}
                  style={{ ...chip(wl === c.k), flex: 1, padding: "7px 0", fontSize: 20, opacity: wl === c.k ? 1 : 0.55 }}>{c.icon}</button>
              ))}
            </div>
          </div>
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
          <div style={rotulo}>cómo se resolvió la comida</div>
          <Fila>
            {(cookingOpts || []).map(o => <button key={o} onClick={() => updateDay(dk, { cookingMode: day.cookingMode === o ? "" : o })} style={chip(day.cookingMode === o, { padding: "7px 12px" })}>{o}</button>)}
          </Fila>
          <AgregarOpcion onAdd={t => onAddOpt("cooking", t)} />
          <input value={day.menu || ""} onChange={e => updateDay(dk, { menu: e.target.value })} placeholder="qué comiste (una línea, opcional)"
            style={{ width: "100%", boxSizing: "border-box", marginTop: 8, border: "none", borderBottom: "1.5px solid #ddd", background: "transparent", fontFamily: C, fontSize: 17, outline: "none", padding: "4px 2px" }} />
          <div style={{ ...rotulo, marginTop: 14 }}>comida</div>
          <Fila estilo={{ marginBottom: 14 }}>
            {COMIDA.map(o => <button key={o.id} onClick={() => patch({ comida: ent.comida === o.id ? null : o.id })} style={chip(ent.comida === o.id, { flex: 1, padding: "11px 0", fontSize: 14 })}>{o.label}</button>)}
          </Fila>
          <div style={rotulo}>agua</div>
          <Fila estilo={{ marginBottom: 14 }}>
            {AGUA.map(o => <button key={o.id} onClick={() => patch({ agua: ent.agua === o.id ? null : o.id })} style={chip(ent.agua === o.id, { flex: 1, padding: "11px 0", fontSize: 14 })}>{o.label}</button>)}
          </Fila>
          <div style={rotulo}>aseo</div>
          <Fila>
            {(aseoOpts || []).map(o => <button key={o} onClick={() => updateDay(dk, { aseoMode: day.aseoMode === o ? "" : o })} style={chip(day.aseoMode === o, { padding: "7px 12px" })}>{o}</button>)}
          </Fila>
          <AgregarOpcion onAdd={t => onAddOpt("aseo", t)} />
        </div>
      )}

      {paso === "toma" && (
        <div>
          <div style={rotulo}>tratamiento{yoNombre ? " · " + yoNombre : ""}</div>
          {!yoId && <div style={{ ...ayuda, marginBottom: 0 }}>Primero agrega a la familia desde la pestaña Salud.</div>}
          {yoId && (
            <>
              <Fila>
                {meds.map(m => {
                  const t = tomaDeDia(m, dk);
                  return <button key={m.id} onClick={() => saveKh(marcarToma(kh, m.id, dk, t === null ? true : null))} style={chip(t !== null)}>{m.title}</button>;
                })}
                {meds.length === 0 && <span style={{ fontFamily: F, fontSize: 12, color: "#bbb" }}>No hay medicamentos activos en Salud para ti.</span>}
                <button onClick={() => abrir.salud({ type: "medicamento", personId: yoId, date: dk })} style={chip(false, { color: "#888" })}>+ medicamento</button>
              </Fila>
              {meds.filter(m => tomaDeDia(m, dk) !== null).map(m => {
                const t = tomaDeDia(m, dk);
                return (
                  <div key={m.id} style={{ marginTop: 10 }}>
                    <div style={{ ...rotulo, marginBottom: 4 }}>{m.title} · hora (opcional)</div>
                    <Fila>{FRANJAS.map(fr => (
                      <button key={fr.id} onClick={() => saveKh(marcarToma(kh, m.id, dk, t === fr.id ? true : fr.id))} style={chip(t === fr.id, { padding: "6px 12px" })}>{fr.label}</button>
                    ))}</Fila>
                  </div>
                );
              })}
            </>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
            <div style={rotulo}>consumo · toca: 1 → más de 1 → nada</div>
            <button onClick={() => setEditando(!editando)} style={{ fontFamily: F, fontSize: 11, color: "#888", background: "transparent", border: "none", cursor: "pointer" }}>{editando ? "listo" : "✎ editar listas"}</button>
          </div>
          <ChipsLista items={cfg.consumo} editando={editando} vacio="Arma tu lista una sola vez (queda solo en tu app)."
            onQuitar={id => saveEstado(quitarItemConfig(estado, "consumo", id))} onAgregar={t => saveEstado(agregarItemConfig(estado, "consumo", t))}
            hijo={it => {
              const n = (ent.consumo || {})[it.id] || 0;
              return <button onClick={() => patch({ consumo: cicloConsumo(ent.consumo, it.id) })} style={chip(n > 0)}>{it.label}{n > 0 ? " · " + NIVELES_CONSUMO.find(x => x.id === n).label : ""}</button>;
            }} />
          <div style={{ marginTop: 16, border: "1px solid #e5e5e5", borderRadius: 12, padding: "10px 12px" }}>
            <button onClick={() => patch({ efectosAbierto: !ent.efectosAbierto })}
              style={{ width: "100%", textAlign: "left", background: "transparent", border: "none", cursor: "pointer", fontFamily: F, fontSize: 13, color: "#111", padding: 0 }}>
              ✨ efectos{(ent.efectos || []).length > 0 ? " · " + ent.efectos.length : ""} {ent.efectosAbierto || (ent.efectos || []).length > 0 ? "▴" : "▾"}
            </button>
            {(ent.efectosAbierto || (ent.efectos || []).length > 0) && (
              <div style={{ marginTop: 8 }}>
                <div style={ayuda}>Sensaciones fuera de lo habitual tras las dosis. Es un registro, no una alerta: si algo es fuerte o te preocupa, se consulta en el momento.</div>
                <ChipsLista items={cfg.efectos} editando={editando} vacio=""
                  onQuitar={id => saveEstado(quitarItemConfig(estado, "efectos", id))} onAgregar={t => saveEstado(agregarItemConfig(estado, "efectos", t))}
                  hijo={it => <button onClick={() => patch({ efectos: alternarLista(ent.efectos, it.id) })} style={chip((ent.efectos || []).includes(it.id), { padding: "6px 10px" })}>{it.label}</button>} />
                <input value={ent.efectosTexto || ""} onChange={e => patch({ efectosTexto: e.target.value })} placeholder="otro (una línea)"
                  style={{ width: "100%", boxSizing: "border-box", marginTop: 8, border: "none", borderBottom: "1.5px solid #ddd", background: "transparent", fontFamily: C, fontSize: 17, outline: "none", padding: "4px 2px" }} />
              </div>
            )}
          </div>
        </div>
      )}

      {paso === "salud" && (
        <div>
          {family.length === 0 && <div style={ayuda}>Primero agrega a la familia desde la pestaña Salud.</div>}
          <Fila>
            {family.map(p => {
              const hoyRegs = events.filter(e => e.personId === p.id && e.start === dk && (e.type === "sintoma" || e.type === "diagnostico"));
              const ill = activeIllness(events, p.id);
              return (
                <button key={p.id} onClick={() => abrir.salud({ type: "sintoma", personId: p.id, date: dk })} style={chip(hoyRegs.length > 0, { padding: "10px 14px" })}>
                  {ill ? "🤒 " : ""}{p.name}{hoyRegs.length ? " · " + hoyRegs.length + " ✓" : ""}
                </button>
              );
            })}
          </Fila>
          {family.some(p => events.some(e => e.personId === p.id && e.start === dk && (e.type === "sintoma" || e.type === "diagnostico"))) && (
            <div style={{ marginTop: 14 }}>
              <div style={rotulo}>anotado hoy</div>
              {family.flatMap(p => events.filter(e => e.personId === p.id && e.start === dk && (e.type === "sintoma" || e.type === "diagnostico")).map(e => (
                <div key={e.id} style={{ fontFamily: F, fontSize: 12, color: "#555", padding: "3px 0" }}>{p.name} — {eventLine(e)}</div>
              )))}
            </div>
          )}
        </div>
      )}

      {paso === "hoy" && (
        <div>
          <Fila>
            {MARCAS_HOY.map(m => {
              const on = marcas.includes(m.id);
              const sug = m.id === "gym" && !on && ejercicioAuto;
              return <button key={m.id} onClick={() => onMarca(dk, m.id)} style={chip(on, sug ? { borderStyle: "solid", borderColor: "#111", color: "#111" } : null)}>{m.icon} {m.label}{sug ? " · hay series" : ""}</button>;
            })}
          </Fila>
          <div style={{ ...rotulo, marginTop: 14 }}>registrar ahora (abre el formulario de siempre)</div>
          <Fila>
            <button onClick={() => abrir.gasto()} style={chip(false)}>💸 gasto</button>
            <button onClick={() => abrir.cartas()} style={chip(false)}>🃏 cartas</button>
          </Fila>
          {citasDia.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={rotulo}>citas de hoy (de Salud)</div>
              {citasDia.map((c, k) => <div key={k} style={{ fontFamily: F, fontSize: 12, color: "#555", padding: "3px 0" }}>{c.icono} {c.hora ? c.hora + " " : ""}{c.texto}</div>)}
            </div>
          )}
          <div style={{ ...rotulo, marginTop: 14 }}>sin otra casa</div>
          <Fila>
            <button onClick={() => patch({ propio: !ent.propio })} style={chip(!!ent.propio)}>✍️ avancé lo mío</button>
            <button onClick={() => patch({ impulsivo: (ent.impulsivo || 0) >= 2 ? 0 : (ent.impulsivo || 0) + 1 })} style={chip((ent.impulsivo || 0) > 0)}>
              ⚡ algo impulsivo{ent.impulsivo ? " · " + (ent.impulsivo >= 2 ? "más de 1" : "1") : ""}
            </button>
          </Fila>
          {(ent.impulsivo || 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={ayuda}>Algo que hiciste sin planearlo y que, en frío, no habrías hecho. Tipo (opcional):</div>
              <Fila>{TIPOS_IMPULSO.map(t => <button key={t.id} onClick={() => patch({ impulsivoTipo: alternarLista(ent.impulsivoTipo, t.id) })} style={chip((ent.impulsivoTipo || []).includes(t.id), { padding: "6px 10px" })}>{t.label}</button>)}</Fila>
            </div>
          )}
        </div>
      )}

      {paso === "bitacora" && (
        <div>
          {day.randomNote && (
            <div style={{ marginBottom: 10 }}>
              <div style={rotulo}>notas rápidas de hoy</div>
              <div style={{ fontFamily: F, fontSize: 12, color: "#777", whiteSpace: "pre-wrap", lineHeight: 1.45 }}>{day.randomNote}</div>
            </div>
          )}
          <textarea value={day.summary || ""} onChange={e => updateDay(dk, { summary: e.target.value })} rows={7}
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
        <button onClick={() => avanzar(paso === "bitacora" ? !!(day.summary || "").trim() : true)} style={chip(true, { padding: "10px 22px", fontSize: 14 })}>
          {i === PASOS.length - 1 ? "terminar ✓" : "siguiente →"}
        </button>
      </div>
    </div>
  );
}

export default EntregaFlujo;
