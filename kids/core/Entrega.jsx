const { useState } = React;
const caja = { fontFamily: "'DM Sans',sans-serif", fontSize: 17, padding: "12px 14px", border: "2px dashed #111", borderRadius: 12, background: "#fff", color: "#111" };
const marcado = { ...caja, background: "#111", color: "#fff" };
const fila = { display: "flex", flexWrap: "wrap", gap: 8 };

function Opciones({ titulo, opciones, valor, onChange, varias }) {
  const activo = o => varias ? (valor || []).includes(o) : valor === o;
  const tocar = o => onChange(varias ? (activo(o) ? valor.filter(x => x !== o) : [...(valor || []), o]) : (activo(o) ? null : o));
  return (
    <div>
      <div style={{ marginBottom: 6, fontWeight: 700 }}>{titulo}</div>
      <div style={fila}>{opciones.map(o => <button key={o} style={activo(o) ? marcado : caja} aria-pressed={activo(o)} onClick={() => tocar(o)}>{o}</button>)}</div>
    </div>
  );
}
const Si = ({ texto, valor, onChange }) => <button style={{ ...(valor ? marcado : caja), textAlign: "left" }} aria-pressed={!!valor} onClick={() => onChange(!valor)}>{valor ? "✓ " : ""}{texto}</button>;

export default function Entrega({ inicial, remedio, hoy, ayer, onGuardar }) {
  const [d, setD] = useState(inicial || {});
  const [paso, setPaso] = useState(0);
  const set = k => v => setD(x => ({ ...x, [k]: v }));
  const bano = d.ultimoBano === hoy ? "hoy" : d.ultimoBano === ayer ? "ayer" : d.ultimoBano ? "antes" : null;
  const pasos = [
    ["Mi triángulo", <>
      <Opciones titulo="¿Cómo dormí?" opciones={["bien", "más o menos", "mal"]} valor={d.sueno} onChange={set("sueno")} />
      <Opciones titulo="¿Qué comí?" opciones={["desayuno", "almuerzo", "once", "cena"]} valor={d.comidas || []} onChange={set("comidas")} varias />
      <Si texto="tomé agua" valor={d.agua} onChange={set("agua")} />
      <Opciones titulo="¿Comí algo dulce?" opciones={["nada", "una vez", "varias"]} valor={d.dulce} onChange={set("dulce")} />
    </>],
    ["Me cuidé", <>
      <Si texto="me lavé los dientes" valor={d.dientes} onChange={set("dientes")} />
      <Si texto="me cambié de ropa" valor={d.ropa} onChange={set("ropa")} />
      <Opciones titulo="Mi último baño" opciones={["hoy", "ayer", "antes"]} valor={bano} onChange={v => set("ultimoBano")(v === "hoy" ? hoy : v === "ayer" ? ayer : d.ultimoBano)} />
      {remedio && <Si texto="mi remedio" valor={d.remedio} onChange={set("remedio")} />}
    </>],
    ["Mi espacio", <>
      <Si texto="hice la cama" valor={d.cama} onChange={set("cama")} />
      <Si texto="en orden: nada en el suelo ni en los rincones" valor={d.orden} onChange={set("orden")} />
    </>],
    ["Cómo estoy", <>
      <Opciones titulo="Hoy me siento" opciones={["😀", "🙂", "😐", "😟", "😢"]} valor={d.animo} onChange={set("animo")} />
      <Opciones titulo="¿Me duele algo?" opciones={["cabeza", "garganta", "guata", "espalda", "brazo", "pierna"]} valor={d.dolor} onChange={set("dolor")} />
      {d.dolor && <Opciones titulo="¿Cuánto?" opciones={["poco", "medio", "mucho"]} valor={d.intensidad} onChange={set("intensidad")} />}
      <Si texto="quiero conversar" valor={d.conversar} onChange={set("conversar")} />
    </>],
    ["Para mañana", <textarea style={{ ...caja, minHeight: 90 }} placeholder="algo que no quiero olvidar" maxLength={200} value={d.manana || ""} onChange={e => set("manana")(e.target.value)} />],
  ];
  const ultimo = paso === pasos.length - 1;
  return (
    <>
      <div style={{ fontFamily: "'Caveat',cursive", fontSize: 32, fontWeight: 700 }}>{pasos[paso][0]} · {paso + 1}/{pasos.length}</div>
      {pasos[paso][1]}
      <div style={fila}>
        {paso > 0 && <button style={caja} onClick={() => setPaso(paso - 1)}>atrás</button>}
        <button style={{ ...marcado, flex: 1 }} onClick={() => ultimo ? onGuardar(d) : setPaso(paso + 1)}>{ultimo ? "entregar" : "seguir"}</button>
      </div>
    </>
  );
}
