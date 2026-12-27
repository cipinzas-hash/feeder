// Mínimo histórico mensual de una variante (media mensual más baja desde feb-2024) a partir del archivo de historial de su grupo: {m, t: {"pid|sub": [desfase, media, mín, máx, …]}}
const sumaMes = (m, k) => { let [y, mo] = m.split("-").map(Number); mo += k; y += Math.floor((mo - 1) / 12); mo = ((mo - 1) % 12 + 12) % 12 + 1; return `${y}-${String(mo).padStart(2, "0")}`; };
export function minHistorico(shard, key) {
  const e = shard && shard.t && shard.t[key];
  if (!Array.isArray(e) || e.length < 4 || typeof shard.m !== "string") return null;
  const [desfase, ...flat] = e; let min = null, mes = null, max = null, n = 0;
  for (let i = 0; i < flat.length; i += 3) { const v = flat[i]; if (!(v > 0)) continue; n++; if (min === null || v < min) { min = v; mes = sumaMes(shard.m, desfase + i / 3); } if (max === null || v > max) max = v; }
  return n ? { min: Math.round(min * 100) / 100, mes, max: Math.round(max * 100) / 100, meses: n } : null;
}
