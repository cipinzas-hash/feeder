// Fecha de lanzamiento de los sets (unificación Pokécripto, 8-dic-2026). Sin React ni red: la usan las tres secciones y las pruebas.
// pokemontcg.io entrega releaseDate con BARRAS ("2025/09/26"); tcgcsv, los sets propios y el catálogo, con guiones ("2025-09-26").
// Comparadas como texto, las dos formas se mezclan mal dentro de un mismo año; por eso todo pasa por `fechaSetISO` antes de ordenar o mostrar.

// "2025/09/26" | "2025-9-6" | "2025-09-26T00:00:00Z" → "2025-09-26"; cualquier otra cosa (vacío, basura) → "".
export function fechaSetISO(f) {
  const m = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(String(f == null ? "" : f));
  if (!m) return "";
  const mes = +m[2], dia = +m[3];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return "";
  return `${m[1]}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// "2025-09-26" → "26 sep 2025"; sin fecha válida → "sin fecha"
export function fmtFechaSet(f) {
  const iso = fechaSetISO(f);
  if (!iso) return "sin fecha";
  const [a, m, d] = iso.split("-");
  return `${+d} ${MESES[+m - 1]} ${a}`;
}

// Orden de lanzamiento: el más reciente primero; los sets sin fecha van AL FINAL (no al principio, como pasa con "" > "2025…" al invertir).
// `desempate(a, b)` opcional para dos sets con la misma fecha (o ambos sin fecha). Devuelve un comparador para `.sort()`.
export const compararSetsPorFecha = (fechaDe, desempate) => (a, b) => {
  const fa = fechaSetISO(fechaDe(a)), fb = fechaSetISO(fechaDe(b));
  if (fa && !fb) return -1;
  if (!fa && fb) return 1;
  return fb.localeCompare(fa) || (desempate ? desempate(a, b) : 0);
};
