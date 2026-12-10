// Digimon: una carta = una IMPRESIÓN (set + número), con sus artes alternativos como VARIANTES (8-dic-2026).
// tcgcsv publica cada arte como un producto distinto («Numemon», «Numemon (Alternative Art)»…), así que antes cada arte era una carta aparte y no se
// veía igual que en Yu-Gi-Oh!/Pokémon. Aquí se juntan los productos del mismo set, mismo número y mismo nombre base.
// Sin React ni red: lo usan el generador (feed/scripts/build-tcgcrypto.mjs), la pantalla y las pruebas.
//
// Para no romper lo que ya registraste: la carta junta conserva el `k` del producto principal (el sin paréntesis; si no hay, el de menor id) y
// `remap` dice a qué carta pasó cada producto absorbido ({ k viejo: k nuevo }). La app lo aplica una vez a las filas guardadas (migrarCardIds).

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const RE_PAR = /\s*\(([^()]*)\)\s*$/;
// «BT14-058 R» → «BT14-058» (el número viene con la rareza pegada)
export const numeroBase = n => String(n || "").trim().split(/\s+/)[0];
// «Numemon (Alternative Art)» → «Alternative Art»; sin paréntesis final → ""
export const sufijoDe = name => { const m = RE_PAR.exec(String(name || "")); return m ? m[1].trim() : ""; };
export const sinSufijo = name => String(name || "").replace(RE_PAR, "").trim();

// items: [{ k, name, setIdx, numero, m, x, v: [[pid, sub, setIdx, numero, rareza, market, low, high], …] }]
// → { cartas: [{ k, n, m, x, v, nombres }], remap: { kViejo: kNuevo } }. Las variantes de una carta junta llevan, como 9.º elemento, el texto entre
// paréntesis de su producto (para distinguir «Alternative Art · Foil» de «Foil»); una carta que no se junta con ninguna queda exactamente como estaba.
export function agruparImpresiones(items) {
  const grupos = new Map();
  for (const it of items) {
    const nb = numeroBase(it.numero);
    const clave = nb ? `${it.setIdx}|${norm(nb)}|${norm(sinSufijo(it.name))}` : `solo|${it.k}`;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(it);
  }
  const cartas = [], remap = {};
  for (const lista of grupos.values()) {
    lista.sort((a, b) => Number(a.k) - Number(b.k) || String(a.k).localeCompare(String(b.k)));
    const principal = lista.find(x => !sufijoDe(x.name)) || lista[0];
    const orden = [principal, ...lista.filter(x => x !== principal)];
    const junta = orden.length > 1;
    const v = [];
    for (const it of orden) for (const fila of it.v) v.push(junta ? [...fila.slice(0, 8), sufijoDe(it.name)] : fila);
    for (const it of orden) if (it !== principal) remap[it.k] = principal.k;
    cartas.push({ k: principal.k, n: principal.name, m: principal.m, x: principal.x, v, nombres: orden.map(x => x.name) });
  }
  return { cartas, remap };
}
