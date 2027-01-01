// FUENTE ÚNICA de precios de Pokémon (issue #48, 14-dic-2026): TCGplayer vía tcgcsv. Sin red ni React.
// Cada fila se amarra a UN producto ("pid|subtipo"). Precio, historial diario e historial mensual son siempre de ese producto.
// Sin producto identificado con certeza no hay número: `precioSinRef`.
import { claveCarta, grupoDeSet } from "./variantes-pokemon.mjs";
import { histMesDeShard, rutaHist } from "./historial-pool.mjs";
import { mezclarHistMes } from "./historial.mjs";
import { precioDeResultados } from "./variantes-filas.mjs";
import { conSnapshot } from "./juegos.mjs";

// Acabado por omisión de una fila sin variante: nunca 1st Edition si existe Unlimited.
const ORDEN = { normal: 0, holofoil: 1, unlimited: 2, "unlimited holofoil": 3, "reverse holofoil": 4, "1st edition": 10, "1st edition holofoil": 11 };
const orden = s => ORDEN[String(s || "").toLowerCase()] ?? 8;
const SUF = { normal: "N", holofoil: "H", "reverse holofoil": "RH", unlimited: "U", "unlimited holofoil": "UH", "1st edition": "1E", "1st edition holofoil": "1EH" };
// «Delta Species» es parte de la carta (δ), no una versión aparte
const esPropia = (v, nombre) => !v[6] && (!v[2] || (/δ/.test(nombre) && v[2] === "Delta Species"));

function listaDe(shard, fila) {
  const probar = [[fila.number, fila.name]];
  const ov = fila.tcgOverride;
  if (ov && ov.number && ov.name) probar.push([ov.number, String(ov.name).replace(/\s+-\s+\S+$/, "")]);
  for (const [n, nom] of probar) {
    const k = claveCarta(n, nom);
    if (shard.cartas && shard.cartas[k]) return { lista: shard.cartas[k] };
    if (shard.u && shard.u[k]) return { unica: shard.u[k] };
  }
  return null;
}

// SET-NNN[-VERSIÓN]. La versión se omite solo si la carta tiene un único acabado en su propio set y la fila es ese.
export function codigoVersion(abrev, fila, lista, pid, sub, nombreGrupo) {
  const n = String(fila.number || "").split("/")[0];
  const base = `${abrev || fila.setCode || "?"}-${/^\d+$/.test(n) ? n.padStart(3, "0") : n}`;
  const v = (lista || []).find(x => x[0] === pid && x[1] === sub);
  if (!v) return base;
  const corto = SUF[String(sub).toLowerCase()] || String(sub).replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
  const propias = lista.filter(x => esPropia(x, fila.name));
  if (esPropia(v, fila.name)) return propias.length > 1 ? `${base}-${corto}` : base;
  const g = v[6] ? String(nombreGrupo(v[6]) || "") : "";
  const texto = /prize pack/i.test(g) && !v[2] ? "Prize Pack" : (v[2] || g);
  const sigla = texto.split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => (/^\d+$/.test(w) ? w : w[0])).join("").toUpperCase() || "V";
  const cod = `${base}-${sigla}${corto === "RH" ? "-RH" : ""}`;
  const choca = lista.some(x => x !== v && (x[6] || x[2]) && x[0] !== pid && (x[2] || "") === (v[2] || "") && x[6] === v[6] && x[1] === sub);
  return choca ? `${cod}-${String(pid).slice(-3)}` : cod;
}

// { pid, sub, grupoId, codigo } o null. `cargar(ruta)` devuelve el JSON de modules/feed/data (o null).
export async function resolverProducto(fila, cargar) {
  const indice = await cargar("pokemon-variantes/index.json");
  let g = fila.set ? grupoDeSet(indice, fila.set) : null;
  if (g && /^RC\d/i.test(fila.number || "")) g = indice.grupos.find(x => /radiant collection/i.test(x.nombre) && x.nombre.startsWith(g.nombre)) || g;
  const shard = g ? await cargar(`pokemon-variantes/${g.id}.json`) : null;
  const hallado = shard ? listaDe(shard, fila) : null;
  const nombreGrupo = id => ((indice && indice.grupos) || []).find(x => x.id === id)?.nombre || "";
  const salida = (pid, sub, grupoId) => ({ pid, sub, grupoId, codigo: codigoVersion(g?.abrev, fila, hallado?.lista, pid, sub, nombreGrupo) });
  const m = /^(\d+)\|(.*)$/.exec(fila.tcgcsvKey || "");
  if (m) return fila.tcgcsvGrupo ? salida(Number(m[1]), m[2], fila.tcgcsvGrupo) : null;
  if (!hallado) return null;
  if (hallado.unica) return salida(hallado.unica[0], hallado.unica[1], shard.g);
  let propias = hallado.lista.filter(v => esPropia(v, fila.name));
  // en algunos sets la propia carta trae etiqueta (H22, «Bulbasaur», «Alternate Full Art»): si no hay ninguna sin ella, valen las del mismo set
  if (!propias.length) propias = hallado.lista.filter(v => !v[6]);
  if (new Set(propias.map(v => v[0])).size !== 1) return null;   // ninguno o varios productos: no se adivina
  const v = [...propias].sort((a, b) => orden(a[1]) - orden(b[1]))[0];
  return salida(v[0], v[1], shard.g);
}

const delProducto = (h, pid, sub) => String(h.tid) === String(pid) && (!h.var || h.var === sub);

// Aplica a la fila el producto resuelto y el precio de hoy. `resultados` = precios del grupo (null = no se pudo leer: la fila no cambia).
export async function aplicarFuente(fila, prod, resultados, cargar, hoy) {
  if (!prod) {
    const o = { ...fila, precioSinRef: true, precioProd: null, tcgMarket: null, tcgLow: null, tcgHigh: null, priceHistory: [] };
    delete o.histMes; delete o.histHasta; delete o.histPend; delete o.codigo;
    return o;
  }
  if (!resultados) return fila;
  const key = `${prod.pid}|${prod.sub}`;
  const propio = (fila.priceHistory || []).filter(h => h && delProducto(h, prod.pid, prod.sub));
  const p = precioDeResultados(resultados, prod.pid, prod.sub);
  const shard = await cargar(rutaHist(3, prod.grupoId));
  const hm = shard ? histMesDeShard(shard, key) : null;
  const estado = await cargar("tcgcrypto-hist/estado.json");
  const o = { ...fila, precioProd: key, codigo: prod.codigo, priceHistory: p ? conSnapshot(propio, p, hoy) : propio };
  delete o.precioSinRef; delete o.histMes; delete o.histHasta; delete o.histPend; delete o.histIntento; delete o.histSin;
  // los meses que la fila ya plegó del MISMO producto no se pierden si el archivo del pool aún no los tiene
  const junto = fila.precioProd === key ? mezclarHistMes(hm, fila.histMes) : hm;
  if (junto) { o.histMes = junto; if (estado?.ultimoMes) o.histHasta = estado.ultimoMes; }
  if (p) Object.assign(o, { tcgMarket: p.market, tcgLow: p.low, tcgHigh: p.high, tcgUpdated: hoy });
  else if (fila.precioProd !== key) Object.assign(o, { tcgMarket: null, tcgLow: null, tcgHigh: null, precioSinRef: true });
  return o;
}
