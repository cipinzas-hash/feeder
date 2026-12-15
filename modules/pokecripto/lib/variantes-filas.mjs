// Variantes de Pokémon como EJEMPLARES (unificación de Pokécripto, 22-nov-2026). Sin React ni red: lo usan la pantalla, el bot y las pruebas.
//
// Regla: cada variante (holo, reverse, Poké Ball, logo de tipo, sello de liga…) que tienes es su propia fila del inventario, con costo,
// cantidad, notas, historial y gráfico propios, igual que en Yu-Gi-Oh!/Digimon. Las filas que ya existían NO se migran: una fila sin
// `tcgcsvKey` sigue siendo «la carta» tal como hasta hoy (precio de la API de la carta base).
//
//   fila con variante  → `tcgcsvKey` = "pid|subtipo", `tcgcsvGrupo` (grupo de tcgcsv donde vive el producto), `tcgcsvPid`, `tcgcsvSub`,
//                        `varianteEtiqueta`. Se repreciea desde tcgcsv (no entra a las fases de la API de Pokémon).
//   fila EXTRA         → además `baseCardId` (la carta de la que sale) y un `cardId` propio (`<carta>~<pid>`), para que la lógica de
//                        colecciones, que busca por cardId, siga viendo UNA fila por carta.
//   fila PROMOVIDA     → la fila «hunting» de la carta que pasa a ser la variante que conseguiste (`variantePromovida`): así la
//                        colección cuenta la carta como conseguida sin crear una fila de más.
import { juegoDe, filaTiene, conSnapshot } from "./juegos.mjs";
import { CAT_JUEGO } from "./historial-pool.mjs";

export const esFilaVariante = f => !!f && !!f.tcgcsvKey && juegoDe(f) === "pokemon";
export const cardIdRaiz = f => (f && (f.baseCardId || f.cardId)) || null;
const CAMPOS_VARIANTE = ["tcgcsvKey", "tcgcsvGrupo", "tcgcsvPid", "tcgcsvSub", "varianteEtiqueta", "varianteTipo", "variantePromovida"];

// Filas (no vendidas) de la misma carta en la misma carpeta que la fila `fila`: la base y sus variantes
export function hermanasDe(inv, fila) {
  if (!fila) return [];
  const raiz = cardIdRaiz(fila);
  return (inv || []).filter(r => r && juegoDe(r) === "pokemon" && cardIdRaiz(r) === raiz && r.carpeta === fila.carpeta && r.estado !== "vendida");
}
// La fila original de la carta que aún no tiene variante asignada (la de siempre)
export const baseSinVariante = hermanas => hermanas.find(r => !r.tcgcsvKey && !r.baseCardId) || null;
export const filaDeVariante = (hermanas, key) => hermanas.find(r => r.tcgcsvKey === key) || null;

const precioDe = v => (v && v.market != null ? { market: v.market, low: v.low != null ? v.low : null, high: v.high != null ? v.high : null, tid: String(v.pid), variant: v.sub || null } : null);
const datosVariante = v => ({ tcgcsvKey: v.key, tcgcsvGrupo: v.grupoId || null, tcgcsvPid: v.pid, tcgcsvSub: v.sub || "", varianteEtiqueta: v.etiqueta, varianteTipo: v.tipo });
function conVariante(fila, v, hoy, extra = {}) {
  const p = precioDe(v);
  return {
    ...fila, ...datosVariante(v), ...extra,
    ...(p ? { tcgMarket: p.market, tcgLow: p.low, tcgHigh: p.high, tcgUpdated: hoy, priceHistory: conSnapshot((fila.priceHistory || []).filter(h => String(h.tid) === p.tid && (!h.var || h.var === p.variant)), p, hoy) } : { tcgMarket: null, tcgLow: null, tcgHigh: null, priceHistory: [] }),
  };
}
// Quitar la variante cambia de producto: su precio e historial salen con ella (el bot pone los de la carta base).
const sinVariante = fila => {
  const o = { ...fila, tcgMarket: null, tcgLow: null, tcgHigh: null, tcgUpdated: null, priceHistory: [] };
  for (const c of [...CAMPOS_VARIANTE, "histMes", "histHasta", "precioProd", "codigo", "precioSinRef"]) delete o[c];
  return o;
};

// Aplica una acción sobre la variante `v` ({key,pid,sub,etiqueta,tipo,market,low,high,grupoId}) de la carta de `fila` y devuelve el
// inventario nuevo (el MISMO arreglo si no hay nada que hacer).
//   agregar → la tengo: promueve la fila «hunting» de la carta, o crea un ejemplar nuevo
//   asignar → la fila original que ya tengo ES esta variante (no crea filas)
//   quitar  → ya no la tengo: desasigna / vuelve a hunting / quita el ejemplar extra
export function aplicarVariantePoke(inventario, { fila, v, accion, hoy, costo }) {
  const inv = Array.isArray(inventario) ? inventario : [];
  if (!fila || !v || !v.key) return inv;
  const hs = hermanasDe(inv, fila);
  const existente = filaDeVariante(hs, v.key);
  const base = baseSinVariante(hs) || (fila.tcgcsvKey || fila.baseCardId ? null : fila);
  // Se opera por IDENTIDAD de la fila, no por id: así una fila nunca arrastra a otra aunque dos tengan el mismo id (inventarios guardados con el fallo de abajo).
  const reemplazar = (viejo, nueva) => inv.map(r => (r === viejo ? nueva : r));
  if (accion === "quitar") {
    if (!existente) return inv;
    if (existente.baseCardId) return inv.filter(r => r !== existente);                       // ejemplar extra: se va
    if (existente.variantePromovida) return reemplazar(existente, { ...sinVariante(existente), estado: "hunting", cantidad: 1, fechaCompra: null });
    return reemplazar(existente, sinVariante(existente));                                       // la fila de siempre: solo pierde la variante
  }
  if (accion === "asignar") {
    if (existente || !base || !filaTiene(base)) return inv;
    return reemplazar(base, conVariante(base, v, hoy));
  }
  // agregar (`costo`: lo que respondió a «¿a cuánto la conseguiste?»; sin respuesta queda en «Costos pendientes»)
  const ec = costo == null || Number.isNaN(costo) ? {} : { costoUSD: costo, costoPreguntado: true };
  if (existente) return filaTiene(existente) ? inv : reemplazar(existente, { ...existente, estado: "en_mano", fechaCompra: existente.fechaCompra || hoy, ...ec });
  if (base && !filaTiene(base)) return reemplazar(base, conVariante(base, v, hoy, { estado: "en_mano", cantidad: 1, fechaCompra: hoy, variantePromovida: true, ...ec }));
  const raiz = cardIdRaiz(fila);
  const o = base || fila;
  // Id y cardId del ejemplar extra: por producto (`pid`). Pero Normal, Reverse y Holo de UNA carta suelen ser el MISMO producto (mismo `pid`, distinto subtipo):
  // si ya hay un ejemplar con ese id/cardId en la carpeta se agrega el subtipo, para que cada variante sea una fila distinta (antes chocaban y la segunda
  // —p. ej. Reverse tras Normal— no se podía marcar sola ni quitar sin arrastrar a la otra). Los ejemplares ya guardados conservan su id.
  let nuevoId = `v:${raiz}:${v.pid}:${o.carpeta}`, nuevoCardId = `${raiz}~${v.pid}`;
  if (inv.some(r => r.id === nuevoId) || hs.some(r => r.cardId === nuevoCardId)) {
    const suf = String(v.sub || "x").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";
    nuevoId += `:${suf}`; nuevoCardId += `-${suf}`;
  }
  const nueva = {
    ...sinVariante(o), id: nuevoId, cardId: nuevoCardId, baseCardId: raiz,
    tcgId: undefined, tcgOverride: undefined, tcgIntento: undefined, histMes: undefined, precioObjetivo: undefined,
    priceHistory: [], tcgMarket: null, tcgLow: null, tcgHigh: null, tcgUpdated: null,
    costoUSD: 0, precioVentaUSD: 0, condicion: "NM", estado: "en_mano", cantidad: 1, notas: "", fechaCompra: hoy, fechaVenta: null, precioVendidoUSD: null, ...ec,
  };
  for (const k of Object.keys(nueva)) if (nueva[k] === undefined) delete nueva[k];
  return [...inv, conVariante(nueva, v, hoy)];
}

// ── Franja de variantes unificada (8-dic-2026): lo que decide la pantalla, sin React ─────────────────────────────────────────────────────
// Casilla «la tengo» de una variante en la franja (la misma de Yu-Gi-Oh!/Digimon):
//   "quitar"    → ya la tengo: se desmarca
//   "preguntar" → tengo la carta de siempre sin variante asignada: hay que saber si ES esta variante (asignar) o es OTRO ejemplar (agregar)
//   "agregar"   → no tengo nada de esta carta o ya tengo otras variantes: ejemplar nuevo / promover la fila hunting
export function accionCasilla(filas, key) {
  const hs = filas || [];
  const f = filaDeVariante(hs, key);
  if (f && filaTiene(f)) return "quitar";
  const base = baseSinVariante(hs);
  return base && filaTiene(base) ? "preguntar" : "agregar";
}
// Variante que queda seleccionada al abrir la ficha (decide precio, gráfico y métricas): la de la fila abierta; si no, la primera que tengo;
// si tengo la carta de siempre sin variante asignada, ninguna (se ve tal cual, como hasta hoy); si no, la base (`claveBase`: Normal, Holo, Reverse…).
export function claveInicial(vs, filas, filaAbierta, claveBase) {
  if (!vs || !vs.length) return null;
  if (filaAbierta && filaAbierta.tcgcsvKey && vs.some(v => v.key === filaAbierta.tcgcsvKey)) return filaAbierta.tcgcsvKey;
  const mia = vs.find(v => { const f = filaDeVariante(filas || [], v.key); return !!f && filaTiene(f); });
  if (mia) return mia.key;
  const base = baseSinVariante(filas || []);
  if (base && filaTiene(base)) return null;
  return (claveBase && vs.some(v => v.key === claveBase)) ? claveBase : vs[0].key;
}
// Filas de una carta de colección (la fila de inventario ligada a la entrada del catálogo, sus variantes y sus ejemplares extra)
export const filasDeColeccion = (inv, filaBase) => (filaBase ? hermanasDe(inv, filaBase) : []);

// Campos que el bot debe conocer de una fila existente cuya variante cambió ({id, _patch}); las filas nuevas se encolan enteras.
export function parcheVariante(antes, despues) {
  const out = [];
  const a = new Map((antes || []).map(f => [f.id, f]));
  for (const f of despues || []) {
    const p = a.get(f.id);
    if (!p || juegoDe(f) !== "pokemon") continue;
    if (CAMPOS_VARIANTE.slice(0, 5).some(c => (p[c] || null) !== (f[c] || null))) {
      const _patch = {}; for (const c of CAMPOS_VARIANTE.slice(0, 5)) _patch[c] = f[c] != null ? f[c] : null;
      out.push({ id: f.id, _patch });
    }
  }
  return out;
}

// ── Precios diarios desde tcgcsv (bot) ─────────────────────────────────────────────────────────
// `resultados` = lo que devuelve tcgcsv `/tcgplayer/3/{grupo}/prices` (results[]): {productId, subTypeName, marketPrice, lowPrice, highPrice}.
export function precioDeResultados(resultados, pid, sub) {
  const rs = (Array.isArray(resultados) ? resultados : []).filter(r => r && Number(r.productId) === Number(pid));
  const r = rs.find(x => (x.subTypeName || "") === (sub || "")) || (rs.length === 1 ? rs[0] : null);
  if (!r || r.marketPrice == null) return null;
  return { market: r.marketPrice, low: r.lowPrice != null ? r.lowPrice : null, high: r.highPrice != null ? r.highPrice : null, tid: String(pid), variant: sub || null };
}
export const gruposDeVariantes = inv => [...new Set((inv || []).filter(f => esFilaVariante(f) && f.estado !== "vendida" && f.tcgcsvGrupo).map(f => f.tcgcsvGrupo))];
export function actualizarPreciosPokeVariantes(inventario, porGrupo, hoy) {
  const inv = Array.isArray(inventario) ? inventario : [];
  let cambiadas = 0;
  const filas = inv.map(f => {
    if (!esFilaVariante(f) || f.estado === "vendida" || !f.tcgcsvGrupo || !porGrupo || !porGrupo[f.tcgcsvGrupo]) return f;
    const p = precioDeResultados(porGrupo[f.tcgcsvGrupo], f.tcgcsvPid, f.tcgcsvSub);
    if (!p) return f;
    const ult = (f.priceHistory || []).filter(h => h && h.date).sort((a, b) => a.date.localeCompare(b.date)).pop();
    if (f.tcgMarket === p.market && f.tcgLow === p.low && f.tcgHigh === p.high && f.tcgUpdated === hoy && ult && ult.date === hoy && ult.tid === p.tid) return f;
    cambiadas++;
    return { ...f, tcgMarket: p.market, tcgLow: p.low, tcgHigh: p.high, tcgUpdated: hoy, priceHistory: conSnapshot(f.priceHistory, p, hoy) };
  });
  return { filas: cambiadas ? filas : inv, cambiadas };
}

// ── Precio diario de CUALQUIER fila con producto de tcgcsv (28-nov-2026) ───────────────────────────────────────────────────────────────
// Las variantes de Pokémon y las cartas de Yu-Gi-Oh!/Digimon agregadas desde el pool (staples fuera de las colecciones, que el catálogo diario no trae)
// se repreciean desde el grupo de tcgcsv de SU producto: cada fila acumula su propio historial, independiente de las demás variantes de la carta.
// Clave de grupo: "<categoría>/<grupo>" (3 Pokémon · 2 Yu-Gi-Oh! · 63 Digimon).
export const esFilaTcgcsv = f => !!f && !!f.tcgcsvKey && !!f.tcgcsvGrupo && f.estado !== "vendida" && !!CAT_JUEGO[juegoDe(f)];
export const claveGrupoTcgcsv = f => `${CAT_JUEGO[juegoDe(f)]}/${f.tcgcsvGrupo}`;
export const gruposTcgcsv = inv => [...new Set((inv || []).filter(esFilaTcgcsv).map(claveGrupoTcgcsv))];
export function actualizarPreciosPorGrupo(inventario, porGrupo, hoy) {
  const inv = Array.isArray(inventario) ? inventario : [];
  let cambiadas = 0;
  const filas = inv.map(f => {
    if (!esFilaTcgcsv(f) || !porGrupo) return f;
    const res = porGrupo[claveGrupoTcgcsv(f)]; if (!res) return f;
    const p = precioDeResultados(res, f.tcgcsvPid, f.tcgcsvSub); if (!p) return f;
    const ult = (f.priceHistory || []).filter(h => h && h.date).sort((a, b) => a.date.localeCompare(b.date)).pop();
    if (f.tcgMarket === p.market && f.tcgLow === p.low && f.tcgHigh === p.high && f.tcgUpdated === hoy && ult && ult.date === hoy && ult.tid === p.tid) return f;
    cambiadas++;
    return { ...f, tcgMarket: p.market, tcgLow: p.low, tcgHigh: p.high, tcgUpdated: hoy, priceHistory: conSnapshot(f.priceHistory, p, hoy) };
  });
  return { filas: cambiadas ? filas : inv, cambiadas };
}

// Fila RECIÉN CREADA (agregar carta) con la variante elegida: su precio e historial son los de ESE producto de tcgcsv, no los de la carta base de la API.
// No cambia el estado (puede ser hunting o Price Watch). `precioVentaUSD` toma el precio de la variante si el usuario no puso uno.
export function nuevaConVariante(nueva, v, hoy, precioPuesto = false) {
  if (!nueva || !v || !v.key) return nueva;
  const limpia = { ...nueva, priceHistory: v.market != null ? [] : nueva.priceHistory };
  const out = conVariante(limpia, v, hoy);
  if (!precioPuesto && v.market != null) out.precioVentaUSD = v.market;
  return out;
}
