// Price Watch · distribución oficial (antes «Misceláneos», 16-dic-2026): UNA colección con todas las ediciones no principales; cada edición es un set dentro de la vista de colección.
import { pokemonVariantesUrl, fetchJsonSafe, staplesUrl, metaUrl } from "../shared/constants.js";
import { PLANTILLA_IMAGEN_POKEMON } from "./lib/imagen-variante.mjs";
import { rutaHist, histMesDeShard, CAT_JUEGO } from "./lib/historial-pool.mjs";
const { useState, useEffect } = React;
let memoria = null; // catálogo ya cargado en esta sesión

export const FAMILIAS = ["Fueron meta", "Staples y meta", "Prize Pack", "McDonald's", "Liga y torneos", "Promos", "Eventos", "Mazos y productos"];
// Energías y Code Cards: se ocultan de entrada para navegar mejor (hay un interruptor para verlas)
export const tipoExtra = n => /code card/i.test(n) ? "codigo" : (/(^|\s)energy$/i.test(n) && !/^energy /i.test(n)) ? "energia" : "";
// Números de serie de Prize Pack que dice una variante («Prize Pack Series 7, 8» → [7, 8])
export const seriesPP = etiqueta => { const m = /series ([\d, ]+)/i.exec(String(etiqueta || "")); return m ? m[1].split(",").map(x => parseInt(x)).filter(Boolean) : []; };
const familiaDe = (nombre, evento) => evento ? "Eventos" : /prize pack/i.test(nombre) ? "Prize Pack" : /mcdonald/i.test(nombre) ? "McDonald's" : /league|championship/i.test(nombre) ? "Liga y torneos" : /promo|black star/i.test(nombre) ? "Promos" : "Mazos y productos";

function printsDe(g) {
  const hoy = new Date().toISOString().slice(0, 10);
  return g.cartas.map(([pid, sub, nombre, numero, rareza, sufijo, market, low, high]) => {
    const image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", pid);
    return {
      cardId: `misc-${pid}|${sub}`, name: nombre, setName: g.nombre, setId: `misc-${g.id}`, releaseDate: g.fecha, carpeta: "misc:todas", familia: familiaDe(g.nombre, false), extra: tipoExtra(nombre),
      number: numero.split("/")[0], numeroCompleto: numero, rarity: rareza, artist: "", image, imageHd: image.replace("_200w", "_in_1000x1000"),
      tcgcsvKey: `${pid}|${sub}`, tcgcsvGrupo: g.id, tcgcsvPid: pid, tcgcsvSub: sub, varianteEtiqueta: [sub, sufijo].filter(Boolean).join(" · "),
      tcgMarket: market ?? null, tcgLow: low ?? null, tcgHigh: high ?? null, tcgUpdated: market != null ? hoy : null,
      priceHistory: market != null ? [{ date: hoy, market, low: low ?? null, high: high ?? null, tid: String(pid), var: sub || null, src: "csv" }] : [],
    };
  }).map(p => {   // las promos de un evento (Pokéween) tienen su propio bloque, con la fecha del evento
    const ev = /pok[eé]ween\s*(\d{4})?/i.exec(p.varianteEtiqueta);
    if (!ev) return p;
    const año = ev[1] || (p.releaseDate || "").slice(0, 4) || "2026";
    return { ...p, setName: `Pokéween ${año}`, setId: `misc-evento-pokeween-${año}`, releaseDate: `${año}-10-01`, familia: "Eventos" };
  });
}

// Dentro de un set: por expansión de origen (el total, p. ej. /086) y luego por número, para que las líneas evolutivas queden juntas.
const claveOrden = p => { const [n, t] = String(p.numeroCompleto || p.number).split("/"); return [parseInt(t) || 0, parseInt(n) || 0]; };
function ordenar(lista) {
  return lista.sort((a, b) => { const [ta, na] = claveOrden(a), [tb, nb] = claveOrden(b); return ta - tb || na - nb || String(a.name).localeCompare(String(b.name)); });
}

export async function historialDePrint(p) {
  const hist = await fetchJsonSafe(pokemonVariantesUrl("index").replace("pokemon-variantes/index.json", rutaHist(CAT_JUEGO.pokemon, p.tcgcsvGrupo)));
  return (hist && histMesDeShard(hist, p.tcgcsvKey)) || null;
}

const limpiaSet = n => String(n).replace(/^[A-Za-z0-9]{1,6}\s*[:-]\s*/, "");
function staplesDe(st, fechas) {   // cartas del meta competitivo (Limitless), una entrada por variante de TCGplayer
  const hoy = new Date().toISOString().slice(0, 10);
  return (st.cartas || []).map(c => {
    const image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", c.pid);
    return {
      cardId: `misc-${c.pid}|${c.sub}`, name: c.nombre, setName: limpiaSet(c.set), setId: `misc-st-${c.grupo}`, releaseDate: fechas.get(String(c.grupo)) || "", carpeta: "misc:todas", familia: "Staples y meta", extra: tipoExtra(c.nombre),
      number: String(c.numero).split("/")[0], numeroCompleto: c.numero, rarity: c.rareza, artist: "", image, imageHd: image.replace("_200w", "_in_1000x1000"),
      tcgcsvKey: `${c.pid}|${c.sub}`, tcgcsvGrupo: c.grupo, tcgcsvPid: c.pid, tcgcsvSub: c.sub, varianteEtiqueta: [c.rareza, c.sub].filter(Boolean).join(" · "),
      tcgMarket: c.market ?? null, tcgLow: c.low ?? null, tcgHigh: c.high ?? null, tcgUpdated: c.market != null ? hoy : null,
      priceHistory: c.market != null ? [{ date: hoy, market: c.market, low: c.low ?? null, high: c.high ?? null, tid: String(c.pid), var: c.sub || null, src: "csv" }] : [],
      meta: { uso: c.uso, copias: c.copias, mazos: c.mazos },
    };
  });
}

// «Fueron meta»: cartas que fueron meta en alguna temporada (por uso o por llegar al top 8), con su estado de rotación y sus impresiones de rareza alta
function fueronDe(fm, fechas) {
  const hoy = new Date().toISOString().slice(0, 10), temps = fm.temporadas || [];
  return (fm.cartas || []).flatMap(c => {
    const pico = Math.max(0, ...Object.values(c.uso || {})), tp = temps.find(t => c.uso && c.uso[t] === pico) || "";
    const estado = c.rotada === true ? "rotada" : c.rotada === null ? "sin letra" : c.fueraDelMeta ? "fuera" : "vigente";
    return (c.impresiones || []).map(i => {
      const image = PLANTILLA_IMAGEN_POKEMON.replace("{id}", i.pid);
      return {
        cardId: `misc-${i.pid}|${i.sub}`, name: c.nombre, setName: limpiaSet(i.set), setId: `misc-fm-${i.grupo}`, releaseDate: fechas.get(String(i.grupo)) || "", carpeta: "misc:todas", familia: "Fueron meta", extra: "",
        number: String(i.numero).split("/")[0], numeroCompleto: i.numero, rarity: i.rareza, artist: "", image, imageHd: image.replace("_200w", "_in_1000x1000"),
        tcgcsvKey: `${i.pid}|${i.sub}`, tcgcsvGrupo: i.grupo, tcgcsvPid: i.pid, tcgcsvSub: i.sub, varianteEtiqueta: [i.rareza, i.sub].filter(Boolean).join(" · "),
        tcgMarket: i.market ?? null, tcgLow: i.low ?? null, tcgHigh: i.high ?? null, tcgUpdated: i.market != null ? hoy : null,
        priceHistory: i.market != null ? [{ date: hoy, market: i.market, low: i.low ?? null, high: i.high ?? null, tid: String(i.pid), var: i.sub || null, src: "csv" }] : [],
        fm: { pico, temporada: tp, uso: c.uso, top8: c.top8, amplitud: c.amplitud, porResultados: !!c.porResultados, estado, marcas: c.marcas, min: i.min ?? null, minMes: i.minMes ?? null, sobreMin: i.sobreMin ?? null },
      };
    });
  });
}
// une las listas: si una impresión ya está (p. ej. como staple), solo se le agrega la información de «fueron meta»
function unir(base, fm) { const por = new Map(base.map(e => [e.cardId, e])); for (const e of fm) { const x = por.get(e.cardId); if (x) x.fm = e.fm; else { por.set(e.cardId, e); base.push(e); } } return base; }

export function Miscelaneos({ volver, onAbrir }) {
  const [avance, setAvance] = useState("Cargando…");
  useEffect(() => {
    let vivo = true;
    (async () => {
      if (memoria) return onAbrir(memoria);
      const [datos, st, indice, fm] = await Promise.all([fetchJsonSafe(pokemonVariantesUrl("miscelaneos")), fetchJsonSafe(staplesUrl()), fetchJsonSafe(pokemonVariantesUrl("index")), fetchJsonSafe(metaUrl("fueron-meta"))]);
      if (!vivo) return;
      const fechas = new Map(((indice && indice.grupos) || []).map(g => [String(g.id), g.fecha || ""]));
      const lista = datos ? ordenar(unir([...datos.grupos.flatMap(printsDe), ...(st ? staplesDe(st, fechas) : [])], fm ? fueronDe(fm, fechas) : [])) : [];
      if (!lista.length) return setAvance("No se pudo cargar el catálogo.");
      memoria = lista;
      onAbrir(lista);
    })();
    return () => { vivo = false; };
  }, []);
  return <div style={{ fontFamily: "'DM Sans',sans-serif", color: "#888" }}>
    <button onClick={volver} style={{ background: "transparent", border: "none", fontSize: 20, color: "#888", cursor: "pointer", padding: 0, marginRight: 10 }}>←</button>
    🎯 Price Watch · {avance}
  </div>;
}
