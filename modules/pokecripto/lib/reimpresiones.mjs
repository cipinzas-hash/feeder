// Misma carta en otra impresión (otro número, arte o set): nombre + PS + habilidad + ataques. Solo Pokémon (con PS).
const plano = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
const linea = s => String(s || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").trim().split(/[\r\n]/)[0];
export const nombreLimpio = n => String(n || "").replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s*-\s*[A-Za-z]{0,5}\d+[A-Za-z]?(\/\w+)?\s*$/, "").trim();
export const esExcluido = grupo => /world championship deck/i.test(grupo || "");
export function firmaCarta(nombre, ext) {
  const hp = ext("HP");
  const ataques = [1, 2, 3, 4].map(i => linea(ext("Attack " + i)).replace(/^\s*\[[^\]]*\]/, "")).map(a => plano(a)).filter(Boolean);
  const hab = /(?:ability|poke-?power|poke-?body)\s*[:\-–—]?\s*([^\n]+)/i.exec(String(ext("CardText") || ext("Card Text")).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  if (!hp || (!ataques.length && !hab)) return "";
  const h = plano(hab ? hab[1] : "");
  return [plano(nombreLimpio(nombre)), plano(hp), ataques.length ? "" : h, ...ataques].join("|") + "#" + h;
}
// Clave de búsqueda y habilidad: una impresión sin habilidad legible calza con la que sí la trae; dos habilidades distintas no.
export const claveFirma = f => f.split("#")[0];
export const mismaHabilidad = (a, b) => { const x = a.split("#")[1], y = b.split("#")[1]; return !x || !y || x.startsWith(y) || y.startsWith(x); };
