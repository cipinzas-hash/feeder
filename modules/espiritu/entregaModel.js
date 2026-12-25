// Entrega de turno (issues #54 y #56). Lógica PURA: sin React, sin localStorage.
//
// PRINCIPIO: una sola fuente de datos. La entrega es una pasada nocturna que LEE y ESCRIBE en las fuentes que ya
// existen en cada módulo; solo guarda por su cuenta lo que no tiene casa en ninguna otra parte.
//   · dayData[dk]: energy, concentration, sleep, humors, workLevel y summary (la bitácora) — campos de siempre —
//     más `animo` (1-5) y el objeto `entrega` con lo que no tiene casa (comida, agua, consumo, efectos, propio, impulsivo…).
//   · calMarks[dk]: social, gym, romantic, compras, melee, pokemon (las marcas del calendario).
//   · kidsHealth (Salud): medicamentos de cada persona con su toma por día (ev.tomas) y los síntomas con "me lo reportó".
//   · entregaEstado (clave nueva): pendientes persistentes, listas de consumo/efectos y "hoy no" por noche.
// Las listas de consumo NO se hardcodean: el repo es público. Las arma el usuario dentro de la app.

export const HORA_ENTREGA = "21:30";
export const FIN_VENTANA_H = 4;
export const DESPUES_MIN = 15;

export const PASOS = ["cuerpo", "comida", "toma", "salud", "hoy", "bitacora"];

// Escalas 1-5 con anclas escritas. El sueño sigue en HORAS (4-10); la carga usa los niveles de workLevel de siempre.
export const ESCALAS = [
  { id: "animo",         label: "ánimo",         icon: "🙂", de: "muy mal",  a: "muy bien" },
  { id: "energy",        label: "energía",       icon: "⚡", de: "en cero",  a: "a tope" },
  { id: "concentration", label: "concentración", icon: "🧠", de: "disperso", a: "enfocado" },
];
export const SUENO_HORAS = [4, 5, 6, 7, 8, 9, 10];
export const CARGA = [{ k: "relajado", icon: "😌" }, { k: "normal", icon: "😐" }, { k: "duro", icon: "😤" }, { k: "libre", icon: "🏖️" }];

export const COMIDA = [{ id: "poco", label: "poco" }, { id: "bien", label: "bien" }, { id: "demas", label: "de más" }];
export const AGUA = [{ id: "poco", label: "poco" }, { id: "bien", label: "bien" }, { id: "harto", label: "harto" }];
export const FRANJAS = [
  { id: "manana", label: "mañana" }, { id: "mediodia", label: "mediodía" },
  { id: "tarde", label: "tarde" }, { id: "noche", label: "noche" },
];
export const NIVELES_CONSUMO = [{ id: 1, label: "1" }, { id: 2, label: "más de 1" }];
export const TIPOS_IMPULSO = [
  { id: "compra", label: "compra" }, { id: "comida", label: "comida" }, { id: "gasto", label: "gasto" },
  { id: "palabras", label: "palabras" }, { id: "otro", label: "otro" },
];
// Efectos: sensaciones tras las dosis (genéricas y editables en la app).
export const EFECTOS_DEFAULT = [
  { id: "ansiedad", label: "ansiedad" }, { id: "palpitaciones", label: "palpitaciones" },
  { id: "irritabilidad", label: "irritabilidad" }, { id: "boca-seca", label: "boca seca" },
  { id: "nauseas", label: "náuseas" }, { id: "mareo", label: "mareo" },
  { id: "dolor-cabeza", label: "dolor de cabeza" }, { id: "apatia", label: "apatía" },
  { id: "bajon", label: "bajón al irse el efecto" },
];
// Marcas del calendario que la entrega puede poner o sacar ("hoy hubo"). Son las mismas del planner.
export const MARCAS_HOY = [
  { id: "social", label: "vi amigos", icon: "🟢" }, { id: "gym", label: "ejercicio", icon: "🏋️" },
  { id: "romantic", label: "romántico", icon: "🌸" }, { id: "compras", label: "compras", icon: "🛒" },
  { id: "melee", label: "melee", icon: "🎮" }, { id: "pokemon", label: "pokémon", icon: "🃏" },
];

const pad = n => String(n).padStart(2, "0");
export const fmtKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const minDeHora = h => { const [a, b] = String(h).split(":").map(Number); return a * 60 + (b || 0); };
const normMarks = m => Array.isArray(m) ? m : (m ? [m] : []);

// ── Ventana de la noche ─────────────────────────────────────────────────────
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
export function respondida(entrega, paso) { return !!(entrega && (entrega.respondidas || []).includes(paso)); }
export function conRespuesta(entrega, paso, patch = {}) {
  const e = { ...(entrega || {}), ...patch };
  const r = new Set(e.respondidas || []); r.add(paso);
  e.respondidas = PASOS.filter(p => r.has(p));
  return e;
}
export function cerrarEntrega(entrega, now = new Date()) { return { ...(entrega || {}), hecha: now.toISOString() }; }
export function alternar(obj, id, valor = true) { const o = { ...(obj || {}) }; if (o[id]) delete o[id]; else o[id] = valor; return o; }
export function cicloConsumo(obj, id) {
  const o = { ...(obj || {}) }; const n = o[id] || 0;
  if (n >= 2) delete o[id]; else o[id] = n + 1;
  return o;
}
export function alternarLista(arr, id) { const a = arr || []; return a.includes(id) ? a.filter(x => x !== id) : [...a, id]; }
// Poner o sacar una marca del calendario de un día (devuelve el nuevo calMarks).
export function conMarcaAlternada(calMarks, dk, marca) {
  const cur = normMarks((calMarks || {})[dk]);
  const next = cur.includes(marca) ? cur.filter(m => m !== marca) : [...cur, marca];
  const out = { ...(calMarks || {}) };
  if (next.length) out[dk] = next; else delete out[dk];
  return out;
}

// ── Estado persistente (entregaEstado) ──────────────────────────────────────
export const estadoVacio = () => ({ pendientes: { enCurso: [], noOlvidar: [] }, config: {}, gate: {} });
export function configDe(estado) {
  const c = (estado && estado.config) || {};
  return { consumo: c.consumo || [], efectos: c.efectos || EFECTOS_DEFAULT };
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
// ¿Quién es "yo" en la lista de Salud? Por defecto el primero de la familia; se puede fijar en entregaEstado.yoId.
export function yoDe(estado, family) {
  const fam = family || [];
  const id = estado && estado.yoId;
  return (fam.find(p => p.id === id) || fam[0] || {}).id || null;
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

// ── Ejercicio sugerido desde las series registradas ─────────────────────────
export function hizoEjercicio(dk, calMarks, ejercicioLog) {
  if (normMarks((calMarks || {})[dk]).includes("gym")) return true;
  const log = (ejercicioLog || {})[dk];
  return !!(log && typeof log === "object" && Object.keys(log).length > 0);
}

// ── Migración explícita v1 → una sola fuente (R8: no destructiva, idempotente) ──
// La primera versión de la entrega guardaba por su cuenta cosas que ya tienen casa. Se mueven UNA vez:
//   entrega.hoy.amigos/ejercicio → marcas social/gym · entrega.bitacora → summary · day.carga → workLevel ·
//   config.toma + entrega.toma/tomaHora → medicamentos de Salud con ev.tomas · entrega.raro → entrega.efectos.
// Lo original queda en entrega.v1 (respaldo). Si aún no hay familia en Salud, la parte de la toma espera.
export function migrarEntregaV1(parts, hoyKey) {
  const estado = (parts && parts.entregaEstado) || {};
  if (estado.migradoV1) return { ...parts, changed: false };
  const dayData = { ...((parts && parts.dayData) || {}) };
  const keys = Object.keys(dayData).filter(k => dayData[k] && (dayData[k].entrega || dayData[k].carga !== undefined)).sort();
  const cfgToma = (estado.config && estado.config.toma) || [];
  if (!keys.length && !cfgToma.length) return { ...parts, changed: false };
  const calMarks = { ...((parts && parts.calMarks) || {}) };
  const kh = parts.kidsHealth || null;
  const family = (kh && kh.family) || [];
  const yoId = yoDe(estado, family);
  const events = [...((kh && kh.events) || [])];
  const nombreToma = id => (cfgToma.find(i => i.id === id) || { label: id }).label;
  let changed = false, tomaPendiente = false;

  const medDe = (label, desde) => {
    const k = String(label).trim().toLowerCase();
    let i = events.findIndex(e => e.type === "medicamento" && e.personId === yoId && String(e.title || "").trim().toLowerCase() === k);
    if (i < 0) {
      events.push({ id: "md_mig_" + slug(label), personId: yoId, type: "medicamento", title: String(label).trim(), dosis: "", freq: "", start: desde, startTime: null, end: null, note: "", tomas: {} });
      i = events.length - 1; changed = true;
    }
    return i;
  };

  keys.forEach(k => {
    const d = { ...dayData[k] }; const bak = {};
    if (d.carga !== undefined) {
      bak.carga = d.carga;
      if (!d.workLevel) d.workLevel = d.carga <= 2 ? "relajado" : d.carga >= 4 ? "duro" : "normal";
      delete d.carga; changed = true;
    }
    if (d.entrega) {
      const e = { ...d.entrega };
      if (e.hoy) {
        const h = { ...e.hoy };
        if (h.amigos !== undefined || h.ejercicio !== undefined) {
          const m = new Set(normMarks(calMarks[k]));
          if (h.amigos) m.add("social"); if (h.ejercicio) m.add("gym");
          if (m.size) calMarks[k] = [...m];
          bak.hoy = { amigos: h.amigos, ejercicio: h.ejercicio }; delete h.amigos; delete h.ejercicio; changed = true;
        }
        if (h.citas !== undefined || h.citaOtra !== undefined) { bak.citas = { citas: h.citas, citaOtra: h.citaOtra }; delete h.citas; delete h.citaOtra; changed = true; }
        e.hoy = h;
      }
      if (e.bitacora) {
        bak.bitacora = e.bitacora; const s = String(d.summary || "").trim();
        d.summary = s ? s + "\n\n" + e.bitacora : e.bitacora; delete e.bitacora; changed = true;
      }
      if (e.raro !== undefined) { e.efectos = e.raro; delete e.raro; changed = true; }
      if (e.raroTexto !== undefined) { e.efectosTexto = e.raroTexto; delete e.raroTexto; changed = true; }
      delete e.raroAbierto;
      if (e.toma || e.tomaHora) {
        if (yoId) {
          bak.toma = { toma: e.toma, tomaHora: e.tomaHora };
          const franja = FRANJAS.some(f => f.id === e.tomaHora) ? e.tomaHora : true;
          Object.keys(e.toma || {}).forEach(id => {
            const i = medDe(nombreToma(id), k);
            events[i] = { ...events[i], tomas: { ...(events[i].tomas || {}), [k]: franja } };
          });
          delete e.toma; delete e.tomaHora; changed = true;
        } else tomaPendiente = true;
      }
      if (Object.keys(bak).length) e.v1 = { ...(e.v1 || {}), ...bak };
      d.entrega = e;
    } else if (Object.keys(bak).length) d.entrega = { v1: bak };
    dayData[k] = d;
  });

  const est = { ...estado };
  if (yoId && !est.yoId) est.yoId = yoId;
  if (!tomaPendiente) {
    if (est.config && est.config.toma) { const { toma, ...rest } = est.config; est.config = rest; changed = true; }
    est.migradoV1 = true; changed = true;
  }
  return { ...parts, dayData, calMarks, kidsHealth: kh ? { ...kh, events } : kh, entregaEstado: est, changed };
}

// ── Para la consulta: resumen de los últimos N días ─────────────────────────
const prom = a => a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null;
const diaSig = k => { const d = new Date(k + "T12:00:00"); d.setDate(d.getDate() + 1); return fmtKey(d); };
export function resumenConsulta(ctx, hastaKey, dias) {
  const { dayData = {}, calMarks = {}, kh = null, yoId = null } = ctx || {};
  const cfg = configDe({ config: ctx && ctx.config });
  const keys = [];
  for (let i = dias - 1; i >= 0; i--) { const d = new Date(hastaKey + "T12:00:00"); d.setDate(d.getDate() - i); keys.push(fmtKey(d)); }
  const dd = keys.map(k => ({ k, d: dayData[k] || {} }));
  const conEntrega = dd.filter(x => entregaHecha(x.d));
  const serie = campo => prom(dd.map(x => x.d[campo]).filter(v => v > 0));
  const nombre = (lista, id) => (lista.find(i => i.id === id) || { label: id }).label;
  const contar = sel => { const c = {}; dd.forEach(x => (sel(x.d) || []).forEach(id => { c[id] = (c[id] || 0) + 1; })); return c; };
  const consumoDias = contar(d => Object.keys((d.entrega && d.entrega.consumo) || {}));
  const efectosDias = contar(d => (d.entrega && d.entrega.efectos) || []);
  const impulsivos = dd.filter(x => x.d.entrega && x.d.entrega.impulsivo).length;
  const conMarca = m => keys.filter(k => normMarks(calMarks[k]).includes(m)).length;
  const duros = dd.filter(x => x.d.workLevel === "duro").length;
  const meds = ((kh && kh.events) || []).filter(e => e.type === "medicamento" && e.personId === yoId);
  const reportes = ((kh && kh.events) || []).filter(e => e.type === "sintoma" && e.personId === yoId && keys.includes(e.start)).length;
  const f = v => v == null ? "—" : String(v);
  const conteoTxt = (c, lista) => Object.keys(c).sort((a, b) => c[b] - c[a]).map(id => `${nombre(lista, id)} ${c[id]} d`).join(" · ") || "—";

  const cruce = meds.map(m => {
    const tomadas = keys.filter(k => (m.tomas || {})[k] !== undefined);
    const con = [], sin = [];
    conEntrega.forEach(x => (((m.tomas || {})[x.k] !== undefined) ? con : sin).push(x));
    const med = (arr, campo) => prom(arr.map(x => x.d[campo]).filter(v => v > 0));
    const sig = arr => prom(arr.map(x => (dayData[diaSig(x.k)] || {}).sleep).filter(v => v > 0));
    const franjas = FRANJAS.map(fr => {
      const ds = tomadas.filter(k => m.tomas[k] === fr.id).map(k => ({ k, d: dayData[k] || {} }));
      return { id: fr.id, label: fr.label, dias: ds.length, suenoSig: sig(ds) };
    }).filter(x => x.dias > 0);
    return {
      id: m.id, label: m.title, diasTomados: tomadas.length, diasCon: con.length, diasSin: sin.length, franjas,
      con: { energia: med(con, "energy"), concentracion: med(con, "concentration"), animo: med(con, "animo"), suenoSig: sig(con) },
      sin: { energia: med(sin, "energy"), concentracion: med(sin, "concentration"), animo: med(sin, "animo"), suenoSig: sig(sin) },
    };
  });

  const L = [];
  L.push(`Resumen ${keys[0]} → ${hastaKey} (${dias} días)`);
  L.push(`Entregas hechas: ${conEntrega.length} de ${dias}`);
  L.push(`Promedios: ánimo ${f(serie("animo"))} · energía ${f(serie("energy"))} · concentración ${f(serie("concentration"))} · sueño ${f(serie("sleep"))} h · días de trabajo duro ${duros}`);
  L.push(`Tratamiento (días con toma): ${cruce.filter(c => c.diasTomados).map(c => `${c.label} ${c.diasTomados} d`).join(" · ") || "—"}`);
  L.push(`Consumo (días): ${conteoTxt(consumoDias, cfg.consumo)}`);
  L.push(`Efectos (días): ${conteoTxt(efectosDias, cfg.efectos)}`);
  const modoDias = campo => { const c = {}; dd.forEach(x => { const v = x.d[campo]; if (v) c[v] = (c[v] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a]).map(v => `${v} ${c[v]} d`).join(" · ") || "—"; };
  L.push(`Cocina (días): ${modoDias("cookingMode")}`);
  L.push(`Aseo (días): ${modoDias("aseoMode")}`);
  L.push(`Síntomas registrados en Salud: ${reportes} · días con algo impulsivo: ${impulsivos} · días con amigos: ${conMarca("social")} · días de ejercicio: ${conMarca("gym")}`);
  cruce.filter(c => c.diasCon > 0 && c.diasSin > 0).forEach(c => {
    L.push(`Con ${c.label} (${c.diasCon} d) vs sin (${c.diasSin} d): energía ${f(c.con.energia)}/${f(c.sin.energia)} · concentración ${f(c.con.concentracion)}/${f(c.sin.concentracion)} · ánimo ${f(c.con.animo)}/${f(c.sin.animo)} · sueño de esa noche ${f(c.con.suenoSig)}/${f(c.sin.suenoSig)} h`);
  });
  cruce.filter(c => c.franjas.length > 1).forEach(c => {
    L.push(`${c.label} por franja: ` + c.franjas.map(x => `${x.label} ${x.dias} d (sueño ${f(x.suenoSig)} h)`).join(" · "));
  });
  return { texto: L.join("\n"), cruce, conEntrega: conEntrega.length, dias };
}

export function diasConEntrega(dayData, keys) { return keys.filter(k => entregaHecha((dayData || {})[k])).length; }

// ── Aviso de uso seguido (issue #59) ────────────────────────────────────────
// 60 min CORRIDOS con la app visible (cuenta aunque solo se estén viendo videos). Se reinicia tras 10 min oculta/apagada.
export const SESION_MIN = 60, SESION_REPITE_MIN = 30, SESION_POSPONE_MIN = 10, SESION_DESCANSO_MIN = 10;
export function sesionCfg(estado) {
  const m = estado && estado.config && estado.config.sesionMin;
  return m === undefined || m === null ? SESION_MIN : (Number(m) || 0);   // 0 = apagado
}
export const sesionVacia = () => ({ inicio: null, ocultoDesde: null, proximo: null, ultimo: null });
// Función pura: recibe el estado de la sesión y el instante; devuelve el nuevo estado y si hay que avisar.
// Un hueco entre llamadas >= descanso (tablet dormida, pestaña congelada) cuenta como descanso real.
export function avanzarSesion(s, { visible, ahora, umbralMin, descansoMin = SESION_DESCANSO_MIN }) {
  if (!umbralMin) return { s: sesionVacia(), avisar: false };
  let n = { ...(s || sesionVacia()) };
  const descanso = descansoMin * 60000;
  if (n.ultimo != null && ahora - n.ultimo >= descanso) n = sesionVacia();
  n.ultimo = ahora;
  if (!visible) {
    if (n.ocultoDesde == null) n.ocultoDesde = ahora;
    if (ahora - n.ocultoDesde >= descanso) return { s: { ...sesionVacia(), ultimo: ahora }, avisar: false };
    return { s: n, avisar: false };
  }
  if (n.ocultoDesde != null) { if (ahora - n.ocultoDesde >= descanso) n = { ...sesionVacia(), ultimo: ahora }; else n.ocultoDesde = null; }
  if (n.inicio == null) { n.inicio = ahora; n.proximo = ahora + umbralMin * 60000; }
  return { s: n, avisar: ahora >= n.proximo };
}
export function posponerSesion(s, ahora, min) { return { ...(s || sesionVacia()), proximo: ahora + min * 60000 }; }

// ── Alertas de aseo en el dashboard (issue #59) ─────────────────────────────
// 1) días seguidos en "vivir en la mugre" — un día SIN registro cuenta como mugre — 2) días sin "aseo profundo".
// Las dos opciones y los umbrales son editables (entregaEstado.config.alertaAseo); 0 apaga la alerta.
export const ASEO_MUGRE = "vivir en la mugre 💀", ASEO_PROFUNDO = "aseo profundo 🫧";
export const ALERTA_MUGRE_DIAS = 7, ALERTA_PROFUNDO_DIAS = 30;
export function alertaAseoCfg(estado) {
  const c = (estado && estado.config && estado.config.alertaAseo) || {};
  const num = (v, d) => v === undefined || v === null ? d : (Number(v) || 0);
  return { mugreOpt: c.mugreOpt || ASEO_MUGRE, profundoOpt: c.profundoOpt || ASEO_PROFUNDO, mugreDias: num(c.mugreDias, ALERTA_MUGRE_DIAS), profundoDias: num(c.profundoDias, ALERTA_PROFUNDO_DIAS) };
}
const aseoDe = (dayData, k) => ((dayData || {})[k] || {}).aseoMode || "";
const diasEntre = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
// Días seguidos (hacia atrás) en mugre o sin registro. Hoy cuenta si está marcado, o si ya pasaron las 21:30 sin registro;
// antes de esa hora un hoy sin registro no cuenta ni corta. No mira antes del primer día con datos.
export function rachaMugre(dayData, now, cfg) {
  const keys = Object.keys(dayData || {}).sort();
  if (!keys.length) return 0;
  const hoy = fmtKey(now), finDia = now.getHours() * 60 + now.getMinutes() >= minDeHora(HORA_ENTREGA);
  const am = aseoDe(dayData, hoy);
  let n = 0;
  if (am === cfg.mugreOpt || (!am && finDia)) n++; else if (am) return 0;
  for (let i = 1; i <= 90; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i); const k = fmtKey(d);
    if (k < keys[0]) break;
    const a = aseoDe(dayData, k);
    if (a === cfg.mugreOpt || !a) n++; else break;
  }
  return n;
}
// Días desde el último aseo profundo registrado (null = ninguno registrado; "desde" = primer día con datos).
export function diasSinProfundo(dayData, now, cfg) {
  const hoy = fmtKey(now);
  const ks = Object.keys(dayData || {}).filter(k => k <= hoy && aseoDe(dayData, k) === cfg.profundoOpt).sort();
  if (ks.length) return { dias: diasEntre(ks[ks.length - 1], hoy), ultimo: ks[ks.length - 1] };
  const todos = Object.keys(dayData || {}).sort();
  return { dias: null, ultimo: null, desde: todos.length ? diasEntre(todos[0], hoy) : 0 };
}
export function alertasAseo({ dayData, estado, now = new Date() } = {}) {
  const cfg = alertaAseoCfg(estado), out = [];
  if (cfg.mugreDias > 0) {
    const n = rachaMugre(dayData, now, cfg);
    if (n >= cfg.mugreDias) out.push({ id: "mugre", n, texto: `🧹 ${n > 30 ? "+30" : n} días seguidos en la mugre`, accion: "Aseo mínimo: 10 min, una sola zona" });
  }
  if (cfg.profundoDias > 0) {
    const r = diasSinProfundo(dayData, now, cfg);
    if (r.dias !== null && r.dias >= cfg.profundoDias) out.push({ id: "profundo", n: r.dias, texto: `🫧 ${r.dias > 99 ? "+99" : r.dias} días sin aseo profundo`, accion: "Aseo profundo: una zona (30 min)" });
    else if (r.dias === null && r.desde >= cfg.profundoDias) out.push({ id: "profundo", n: r.desde, texto: "🫧 sin aseo profundo registrado", accion: "Aseo profundo: una zona (30 min)" });
  }
  return out;
}
// Ajustes editables de avisos y alertas (todo dentro de entregaEstado.config).
export function ajustarConfig(estado, clave, valor) {
  const v = Math.max(0, Math.floor(Number(valor) || 0));
  const cfg = { ...((estado || {}).config || {}) };
  if (clave === "sesionMin") cfg.sesionMin = v;
  else if (clave === "mugreDias" || clave === "profundoDias") cfg.alertaAseo = { ...(cfg.alertaAseo || {}), [clave]: v };
  else return estado;
  return { ...(estado || {}), config: cfg };
}
export function silenciarSesionHoy(estado, hoyKey) { return { ...(estado || {}), sesionSilencio: hoyKey }; }
