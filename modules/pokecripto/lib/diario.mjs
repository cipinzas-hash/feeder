// Historial DIARIO compacto (issue #49): fila.dh = {d: primer día, p: [precio | null, …]}, un número por día.
// Solo snapshots del producto de la fila (tcgcsv): la fuente, el id y el acabado salen de la propia fila, no se repiten.
const DIA = 864e5;
const t = d => Date.parse(d + "T12:00:00Z");
const iso = n => new Date(n).toISOString().slice(0, 10);

export function productoFila(f) {
  const m = /^(\d+)\|(.*)$/.exec(f?.precioProd || f?.tcgcsvKey || "");
  return m ? { pid: m[1], sub: m[2] } : null;
}
export function desempaquetar(f) {
  if (!f || !f.dh) return f;
  const { dh, ...o } = f, prod = productoFila(f);
  const dias = (dh.p || []).flatMap((v, i) => (v > 0 ? [{ date: iso(t(dh.d) + i * DIA), market: v, src: "csv", ...(prod ? { tid: prod.pid, var: prod.sub } : {}) }] : []));
  const porFecha = new Map([...dias, ...(o.priceHistory || [])].map(h => [h.date, h]));
  return { ...o, priceHistory: [...porFecha.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}
// Lo que no sea diario del producto (agregados, otra fuente) se queda tal cual en priceHistory.
export function empaquetar(f) {
  const prod = productoFila(f);
  if (!prod) return f;
  const entra = h => h && h.date && !h.agg && h.src === "csv" && String(h.tid) === prod.pid && h.market > 0;
  const full = desempaquetar(f), dias = (full.priceHistory || []).filter(entra).sort((a, b) => a.date.localeCompare(b.date));
  if (!dias.length) return full;
  const d = dias[0].date, p = Array(Math.round((t(dias.at(-1).date) - t(d)) / DIA) + 1).fill(null);
  for (const h of dias) p[Math.round((t(h.date) - t(d)) / DIA)] = h.market;
  return { ...full, priceHistory: full.priceHistory.filter(h => !entra(h)), dh: { d, p } };
}
// Agrega precios de días pasados ({fecha: precio}) sin pisar los que la fila ya tiene.
export function rellenarDias(f, porFecha) {
  const prod = productoFila(f);
  if (!prod) return f;
  const tengo = new Set((f.priceHistory || []).map(h => h.date));
  const nuevos = Object.entries(porFecha).filter(([d, v]) => v > 0 && !tengo.has(d)).map(([date, market]) => ({ date, market, src: "csv", tid: prod.pid, var: prod.sub }));
  return nuevos.length ? { ...f, priceHistory: [...(f.priceHistory || []), ...nuevos].sort((a, b) => a.date.localeCompare(b.date)) } : f;
}
