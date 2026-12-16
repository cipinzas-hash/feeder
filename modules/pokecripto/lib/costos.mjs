// Costo de compra de cada ejemplar (issue #50, #51). Sin React: se prueba en node.
//  · al marcar una copia se pregunta «¿a cuánto la conseguiste?» (variantes-filas.mjs, juegos.mjs)
//  · las cartas que ya tienes sin costo se piden UNA vez en «Costos pendientes»
// `costoPreguntado` marca «ya se preguntó»: se pone al responder (también 0) o al saltar, y no vuelve a salir. Editar el costo a mano también cuenta.
import { filaTiene } from "./juegos.mjs";

// Price Watch es una lista de seguimiento (cartas que NO tengo): nunca pide costo, aunque la fila tenga otro estado.
export const esPriceWatch = f => /(^|::)Price Watch$/.test(String(f && f.carpeta || ""));
export const sinCosto = f => filaTiene(f) && !esPriceWatch(f) && !(f.costoUSD > 0) && !f.costoPreguntado;
export const pendientesDeCosto = inv => (Array.isArray(inv) ? inv : []).filter(sinCosto);

// "8,50", "$8.5", " 12 " → número; "" → null (sin respuesta); basura o negativo → NaN
export function leerCosto(txt) {
  const s = String(txt ?? "").replace(/[\s$]/g, "").replace(",", ".");
  if (s === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return parseFloat(s);
}

// Respuestas = [{ id, costo }]: `costo` número (0 = regalo/no recuerdo) o null (saltar). En ambos casos la fila queda como ya preguntada.
export function responderCostos(inv, respuestas) {
  const por = new Map((respuestas || []).map(r => [r.id, r]));
  let cambio = false;
  const out = (Array.isArray(inv) ? inv : []).map(f => {
    const r = por.get(f.id);
    if (!r || !filaTiene(f)) return f;
    cambio = true;
    return { ...f, ...(r.costo > 0 ? { costoUSD: r.costo } : {}), costoPreguntado: true };
  });
  return cambio ? out : inv;
}

// Pregunta al marcar. Devuelve número (también 0) o undefined si lo deja vacío/cancela: la copia se marca igual y queda en «Costos pendientes».
export function pedirCosto(detalle) {
  if (typeof window === "undefined" || !window.prompt) return undefined;
  let msg = `¿A cuánto la conseguiste? (US$)${detalle ? `\n${detalle}` : ""}\n\nVacío o Cancelar = sin costo por ahora. 0 = regalo.`;
  for (let i = 0; i < 3; i++) {
    const r = window.prompt(msg, "");
    if (r == null) return undefined;
    const n = leerCosto(r);
    if (n === null) return undefined;
    if (!Number.isNaN(n)) return n;
    msg = `Escribe solo el número en dólares, por ejemplo 8.50\n\n${msg.replace(/^Escribe solo[^\n]*\n\n/, "")}`;
  }
  return undefined;
}
