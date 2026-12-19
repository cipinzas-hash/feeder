// Entrega de turno (issue #54). Lógica PURA: sin React, sin localStorage.
// Todo lo que persiste vive en dos lugares y nada más:
//   · dayData[dk]: campos existentes (energy, concentration, sleep, humors) + animo, carga y
//     el objeto `entrega` (opcional, un solo objeto por día).
//   · entregaEstado (clave nueva, viaja en export/import): pendientes persistentes,
//     listas configurables (toma / consumo / efectos) y "hoy no" por noche.
// Las listas de toma y consumo NO se hardcodean: el repo es público. Las define el usuario
// dentro de la app y viajan solo por Angst-data (privado).

export const HORA_ENTREGA = "21:30";       // alarma del teléfono + aviso al abrir
export const FIN_VENTANA_H = 4;            // de 21:30 a 04:00 se sigue contando para el día que terminó
export const DESPUES_MIN = 15;             // "Después" vuelve a aparecer pasado este tiempo

export const PASOS = ["cuerpo", "comida", "toma", "hoy", "bitacora"];

// Escalas 1-5 con anclas escritas (didáctico). Energía y concentración son las series existentes.
export const ESCALAS = [
  { id: "animo",         label: "ánimo",         icon: "🙂", de: "muy mal",  a: "muy bien" },
  { id: "energy",        label: "energía",       icon: "⚡", de: "en cero",  a: "a tope" },
  { id: "concentration", label: "concentración", icon: "🧠", de: "disperso", a: "enfocado" },
  { id: "carga",         label: "carga del día", icon: "🏔️", de: "liviano",  a: "al límite" },
];
// El sueño sigue en HORAS (4–10), como en el registro anterior.
export const SUENO_HORAS = [4, 5, 6, 7, 8, 9, 10];

export const COMIDA = [{ id: "poco", label: "poco" }, { id: "bien", label: "bien" }, { id: "demas", label: "de más" }];
export const AGUA = [{ id: "poco", label: "poco" }, { id: "bien", label: "bien" }, { id: "harto", label: "harto" }];
export const HORA_TOMA = [{ id: "manana", label: "mañana" }, { id: "mediodia", label: "mediodía" }, { id: "tarde", label: "tarde" }];
export const NIVELES_CONSUMO = [{ id: 1, label: "1" }, { id: 2, label: "más de 1" }];
export const TIPOS_IMPULSO = [
  { id: "compra", label: "compra" }, { id: "comida", label: "comida" }, { id: "gasto", label: "gasto" },
  { id: "palabras", label: "palabras" }, { id: "otro", label: "otro" },
];
// Chips de "algo raro": efectos comunes y genéricos (editable en la app).
export const EFECTOS_DEFAULT = [
  { id: "ansiedad", label: "ansiedad" }, { id: "palpitaciones", label: "palpitaciones" },
  { id: "irritabilidad", label: "irritabilidad" }, { id: "boca-seca", label: "boca seca" },
  { id: "nauseas", label: "náuseas" }, { id: "mareo", label: "mareo" },
  { id: "dolor-cabeza", label: "dolor de cabeza" }, { id: "apatia", label: "apatía" },
  { id: "bajon", label: "bajón al irse el efecto" },
];

const pad = n => String(n).padStart(2, "0");
export const fmtKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const minDeHora = h => { const [a, b] = String(h).split(":").map(Number); return a * 60 + (b || 0); };

// ── Ventana de la noche ─────────────────────────────────────────────────────
// Antes de las 04:00 la entrega sigue siendo la del día que acaba de terminar.
export function diaEntrega(now = new Date()) {
  const d = new Date(now);
  if (d.getHours() < FIN_VENTANA_H) d.setDate(d.getDate() - 1);
  return fmtKey(d);
}
export function enVentana(now = new Date(), hora = HORA_ENTREGA) {
  const m = now.getHours() * 60 + now.getMinutes();
  return m >= minDeHora(hora) || now.getHours() < FIN_VENTANA_H;
}
export const entregaHecha = day => !!(day && day.entrega && day.entrega.hecha);

// ¿Hay que ofrecer la entrega ahora? despuesTs = último "Después" de esta sesión (ms).
export function debePedir({ now = new Date(), dayData = {}, estado = {}, despuesTs = 0 } = {}) {
  if (!enVentana(now)) return false;
  const dk = diaEntrega(now);
  if (entregaHecha(dayData[dk])) return false;
  if ((estado.gate || {})[dk] === "hoy-no") return false;
  if (despuesTs && now.getTime() - despuesTs < DESPUES_MIN * 60000) return false;
  return true;
}
export function marcarHoyNo(estado, dk) {
  return { ...(estado || {}), gate: { ...((estado || {}).gate || {}), [dk]: "hoy-no" } };
}

// ── La entrega dentro del día ───────────────────────────────────────────────
// Avanzar un paso sin marcar = "nada de eso" (queda en respondidas). Saltar = sin dato (no entra).
export function respondida(entrega, paso) { return !!(entrega && (entrega.respondidas || []).includes(paso)); }
export function conRespuesta(entrega, paso, patch = {}) {
  const e = { ...(entrega || {}), ...patch };
  const r = new Set(e.respondidas || []); r.add(paso);
  e.respondidas = PASOS.filter(p => r.has(p));
  return e;
}
export function cerrarEntrega(entrega, now = new Date()) {
  return { ...(entrega || {}), hecha: now.toISOString() };
}
export function alternar(obj, id, valor = true) {
  const o = { ...(obj || {}) };
  if (o[id]) delete o[id]; else o[id] = valor;
  return o;
}
// Consumo con dos niveles: sin marcar → 1 → "más de 1" → sin marcar.
export function cicloConsumo(obj, id) {
  const o = { ...(obj || {}) };
  const n = o[id] || 0;
  if (n >= 2) delete o[id]; else o[id] = n + 1;
  return o;
}
export function alternarLista(arr, id) {
  const a = arr || [];
  return a.includes(id) ? a.filter(x => x !== id) : [...a, id];
}

// ── Estado persistente (entregaEstado) ──────────────────────────────────────
export const estadoVacio = () => ({ pendientes: { enCurso: [], noOlvidar: [] }, config: {}, gate: {} });
export function configDe(estado) {
  const c = (estado && estado.config) || {};
  return { toma: c.toma || [], consumo: c.consumo || [], efectos: c.efectos || EFECTOS_DEFAULT };
}
const slug = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
export function agregarItemConfig(estado, lista, label) {
  const t = String(label || "").trim();
  if (!t) return estado;
  const cfg = configDe(estado);
  if (cfg[lista].some(i => i.label.toLowerCase() === t.toLowerCase())) return estado;
  let id = slug(t); const usados = new Set(cfg[lista].map(i => i.id));
  while (usados.has(id)) id += "-";
  return { ...(estado || {}), config: { ...((estado || {}).config || {}), [lista]: [...cfg[lista], { id, label: t }] } };
}
export function quitarItemConfig(estado, lista, id) {
  const cfg = configDe(estado);
  return { ...(estado || {}), config: { ...((estado || {}).config || {}), [lista]: cfg[lista].filter(i => i.id !== id) } };
}

// ── Pendientes persistentes (en curso / no olvidar) ─────────────────────────
export const TIPOS_PENDIENTE = ["enCurso", "noOlvidar"];
export function pendientesDe(estado) {
  const p = (estado && estado.pendientes) || {};
  return { enCurso: p.enCurso || [], noOlvidar: p.noOlvidar || [] };
}
export const abiertos = lista => (lista || []).filter(x => !x.cerrado);
export function agregarPendiente(estado, tipo, texto, hoyKey, id) {
  const t = String(texto || "").trim();
  if (!t || !TIPOS_PENDIENTE.includes(tipo)) return estado;
  const p = pendientesDe(estado);
  const nuevo = { id: id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), t, creado: hoyKey };
  return { ...(estado || {}), pendientes: { ...p, [tipo]: [...p[tipo], nuevo] } };
}
// Cerrar conserva el ítem con su fecha de cierre (queda como registro de lo resuelto).
export function cerrarPendiente(estado, tipo, id, hoyKey) {
  const p = pendientesDe(estado);
  return { ...(estado || {}), pendientes: { ...p, [tipo]: p[tipo].map(x => x.id === id ? { ...x, cerrado: hoyKey } : x) } };
}
export function reabrirPendiente(estado, tipo, id) {
  const p = pendientesDe(estado);
  return { ...(estado || {}), pendientes: { ...p, [tipo]: p[tipo].map(x => { if (x.id !== id) return x; const { cerrado, ...r } = x; return r; }) } };
}
export function quitarPendiente(estado, tipo, id) {
  const p = pendientesDe(estado);
  return { ...(estado || {}), pendientes: { ...p, [tipo]: p[tipo].filter(x => x.id !== id) } };
}
export function primerNoOlvidar(estado) {
  const a = abiertos(pendientesDe(estado).noOlvidar);
  return a.length ? a[0] : null;
}

// ── Hoy hubo: prellenado desde lo que Angst ya sabe ─────────────────────────
// ejercicio: marca de gimnasio del día o series hechas en ejercicioLog.
export function hizoEjercicio(dk, calMarks, ejercicioLog) {
  const v = (calMarks || {})[dk];
  const marks = Array.isArray(v) ? v : (v ? [v] : []);
  if (marks.includes("gym")) return true;
  const log = (ejercicioLog || {})[dk];
  return !!(log && typeof log === "object" && Object.keys(log).length > 0);
}

// ── Para la consulta: resumen de los últimos N días ─────────────────────────
const prom = a => a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null;
const diaSig = k => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() + 1); return fmtKey(d); };
export function resumenConsulta(dayData, hastaKey, dias, config) {
  const cfg = configDe({ config });
  const keys = [];
  for (let i = dias - 1; i >= 0; i--) { const d = new Date(hastaKey + "T12:00:00"); d.setDate(d.getDate() - i); keys.push(fmtKey(d)); }
  const dd = keys.map(k => ({ k, d: dayData[k] || {} }));
  const conEntrega = dd.filter(x => entregaHecha(x.d));
  const serie = campo => prom(dd.map(x => x.d[campo]).filter(v => v > 0));
  const nombre = (lista, id) => (lista.find(i => i.id === id) || { label: id }).label;
  const contar = (sel) => { const c = {}; dd.forEach(x => (sel(x.d) || []).forEach(id => { c[id] = (c[id] || 0) + 1; })); return c; };
  const tomaDias = contar(d => Object.keys((d.entrega && d.entrega.toma) || {}));
  const consumoDias = contar(d => Object.keys((d.entrega && d.entrega.consumo) || {}));
  const rarosDias = contar(d => (d.entrega && d.entrega.raro) || []);
  const impulsivos = dd.filter(x => x.d.entrega && x.d.entrega.hoy && x.d.entrega.hoy.impulsivo).length;
  const amigos = dd.filter(x => x.d.entrega && x.d.entrega.hoy && x.d.entrega.hoy.amigos).length;
  // Con y sin cada ítem de toma: mismo día (energía, concentración, ánimo, carga) y día siguiente (sueño, comida).
  const cruce = cfg.toma.map(it => {
    const con = [], sin = [];
    conEntrega.forEach(x => ((x.d.entrega.toma || {})[it.id] ? con : sin).push(x));
    const m = (arr, campo) => prom(arr.map(x => x.d[campo]).filter(v => v > 0));
    const sig = (arr, f) => prom(arr.map(x => f(dayData[diaSig(x.k)] || {})).filter(v => v > 0));
    return {
      id: it.id, label: it.label, diasCon: con.length, diasSin: sin.length,
      con: { energia: m(con, "energy"), concentracion: m(con, "concentration"), animo: m(con, "animo"), carga: m(con, "carga"), suenoSig: sig(con, d => d.sleep) },
      sin: { energia: m(sin, "energy"), concentracion: m(sin, "concentration"), animo: m(sin, "animo"), carga: m(sin, "carga"), suenoSig: sig(sin, d => d.sleep) },
    };
  });
  const lineaConteo = (c, lista) => Object.keys(c).sort((a, b) => c[b] - c[a]).map(id => `${nombre(lista, id)} ${c[id]} d`).join(" · ") || "—";
  const f = v => v == null ? "—" : String(v);
  const L = [];
  L.push(`Resumen ${keys[0]} → ${hastaKey} (${dias} días)`);
  L.push(`Entregas hechas: ${conEntrega.length} de ${dias}`);
  L.push(`Promedios: ánimo ${f(serie("animo"))} · energía ${f(serie("energy"))} · concentración ${f(serie("concentration"))} · carga ${f(serie("carga"))} · sueño ${f(serie("sleep"))} h`);
  L.push(`Tratamiento (días con toma): ${lineaConteo(tomaDias, cfg.toma)}`);
  L.push(`Consumo (días): ${lineaConteo(consumoDias, cfg.consumo)}`);
  L.push(`Algo raro (días): ${lineaConteo(rarosDias, cfg.efectos)}`);
  L.push(`Días con algo impulsivo: ${impulsivos} · días con amigos: ${amigos}`);
  cruce.filter(c => c.diasCon > 0 && c.diasSin > 0).forEach(c => {
    L.push(`Con ${c.label} (${c.diasCon} d) vs sin (${c.diasSin} d): energía ${f(c.con.energia)}/${f(c.sin.energia)} · concentración ${f(c.con.concentracion)}/${f(c.sin.concentracion)} · ánimo ${f(c.con.animo)}/${f(c.sin.animo)} · sueño de esa noche ${f(c.con.suenoSig)}/${f(c.sin.suenoSig)} h`);
  });
  return { texto: L.join("\n"), cruce, conEntrega: conEntrega.length, dias };
}

// Días con entrega dentro de una lista de claves (reemplaza las rachas: sin reinicio).
export function diasConEntrega(dayData, keys) {
  return keys.filter(k => entregaHecha((dayData || {})[k])).length;
}
