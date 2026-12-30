// Qué enciende el indicador. Puro: lo usan Manager, el dashboard y el test.
export function pendientes(hijos, hoy) {
  const out = [];
  for (const { usuario, fecha, dia, revision } of hijos) {
    if (!dia) continue;
    const rev = revision || {};
    const base = { usuario, fecha };
    if (dia.cama && dia.orden && !rev.orden) out.push({ ...base, tipo: "orden", texto: "cama y orden por aprobar" });
    if (dia.conversar && !rev.conversar) out.push({ ...base, tipo: "conversar", texto: "quiere conversar" });
    if (dia.dolor && !rev.dolor) out.push({ ...base, tipo: "dolor", texto: `malestar: ${dia.dolor} (${dia.intensidad || "?"})` });
    if (dia.ultimoBano) {
      const n = Math.round((Date.parse(hoy) - Date.parse(dia.ultimoBano)) / 86400000);
      if (n >= 3) out.push({ ...base, tipo: "bano", texto: `${n} días sin baño` });
    }
  }
  return out;
}
