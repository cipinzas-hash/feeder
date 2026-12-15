// Variantes de Pokémon dentro de Pokécripto (variantes, 20-nov-2026): panel del detalle e insignias de las tarjetas, con el MISMO
// formato que Yu-Gi-Oh! y Digimon (lib/variantes-comunes.mjs). Datos: catálogo por set de tcgcsv (build-pokemon-variantes.mjs), un archivo
// por set que se carga solo al abrir o mostrar una carta de ese set (≤135 KB) y se guarda en memoria.
// Muestra qué variantes existen (holo, reverse, Poké Ball, logo de tipo, sellos de campeonato / evento / prerelease / liga) y cuánto
// cuesta cada una, y deja MARCAR cuál tienes: cada variante es su propio ejemplar (ver lib/variantes-filas.mjs).
import { pokemonVariantesUrl, fetchJsonSafe } from "../shared/constants.js";
import { grupoDeSet, variantesDeShard } from "./lib/variantes-pokemon.mjs";
import { filaDeVariante, accionCasilla } from "./lib/variantes-filas.mjs";
import { FranjaVariantes, Insignia } from "./FranjaVariantes.jsx";
import { pedirCosto } from "./lib/costos.mjs";
import { filaTiene } from "./lib/juegos.mjs";

const { useState, useEffect, useMemo } = React;
const fmtUSD = n => "$" + parseFloat(n || 0).toFixed(2);   // (copia local: PokecriptoPage importa este módulo)
const f = { fontFamily: "'DM Sans',sans-serif" }, cv = { fontFamily: "'Caveat',cursive" };

// Caché de módulo: índice, shards por grupo y suscriptores (para re-renderizar cuando llega un shard)
const cache = { indice: undefined, indiceP: null, shards: new Map(), promesas: new Map(), subs: new Set() };
const avisar = () => cache.subs.forEach(fn => fn());
function cargarIndice() {
  if (cache.indice !== undefined) return Promise.resolve(cache.indice);
  if (!cache.indiceP) cache.indiceP = fetchJsonSafe(pokemonVariantesUrl("index")).then(d => { cache.indice = d || null; avisar(); return cache.indice; });
  return cache.indiceP;
}
function cargarShard(id) {
  if (cache.shards.has(id)) return Promise.resolve(cache.shards.get(id));
  if (!cache.promesas.has(id)) cache.promesas.set(id, fetchJsonSafe(pokemonVariantesUrl(String(id))).then(d => { cache.shards.set(id, d || null); avisar(); return d; }));
  return cache.promesas.get(id);
}
// Lectura síncrona (para las tarjetas): undefined = aún no se sabe; [] = no tiene varias variantes
function leer(setNombre, numero, nombre) {
  if (cache.indice === undefined) return undefined;
  if (!cache.indice) return [];
  const g = grupoDeSet(cache.indice, setNombre);
  if (!g) return [];
  if (!cache.shards.has(g.id)) return undefined;
  const sh = cache.shards.get(g.id);
  return sh ? variantesDeShard(sh, cache.indice, numero, nombre) : [];
}
// `activo` = false: no carga nada (para engancharlo en la pantalla principal sin pedir el índice hasta que haya una ficha abierta)
export function useVariantesPokemon(setNombre, numero, nombre, activo = true) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!activo) return undefined;
    const fn = () => tick(n => n + 1);
    cache.subs.add(fn);
    cargarIndice().then(idx => { if (!idx) return; const g = grupoDeSet(idx, setNombre); if (g) cargarShard(g.id); });
    return () => { cache.subs.delete(fn); };
  }, [setNombre, activo]);
  return activo ? leer(setNombre, numero, nombre) : undefined;
}

// Cartas de una colección que tienen alguna variante de SELLO (liga, prerelease, campeonato…): para el chip 🏅, igual que en Yu-Gi-Oh!/Digimon.
// `cartas`: [{cardId, setName|set, number, name}]. Carga el catálogo de variantes de los sets de la colección (uno por set, ≤135 KB, en memoria)
// y devuelve { ids: Set de cardId con sello, pendientes: cuántas cartas aún no se pueden saber }.
export function useSellosPokemon(cartas, activo) {
  const [version, setVersion] = useState(0);
  const claveSets = activo ? [...new Set((cartas || []).map(c => c.setName || c.set))].join("|") : "";
  useEffect(() => {
    if (!activo) return undefined;
    const fn = () => setVersion(n => n + 1);
    cache.subs.add(fn);
    cargarIndice().then(idx => {
      if (!idx) return;
      const vistos = new Set();
      for (const c of cartas || []) { const g = grupoDeSet(idx, c.setName || c.set); if (g && !vistos.has(g.id)) { vistos.add(g.id); cargarShard(g.id); } }
    });
    return () => { cache.subs.delete(fn); };
  }, [activo, claveSets]);   // eslint-disable-line
  return useMemo(() => {
    const ids = new Set(), mapa = new Map(); let pendientes = 0;   // mapa: cardId → variantes (solo las ya cargadas)
    if (!activo) return { ids, pendientes, mapa };
    for (const c of cartas || []) {
      const vs = leer(c.setName || c.set, c.number, c.name);
      if (vs === undefined) pendientes++; else { mapa.set(c.cardId, vs); if (vs.some(v => v.esSello)) ids.add(c.cardId); }
    }
    return { ids, pendientes, mapa };
  }, [activo, claveSets, version]);   // eslint-disable-line
}

// Insignias de las tarjetas de las colecciones, IGUALES a las de Yu-Gi-Oh!/Digimon (misma insignia, mismos máximos por tamaño): llena si la tienes,
// con borde si no. Solo si la carta tiene varias variantes. `tengo` = Set de claves de las variantes que tengo.
export function InsigniasPokemon({ set, number, name, view = "M", tengo }) {
  const vs = useVariantesPokemon(set, number, name);
  if (!vs || vs.length < 2) return null;
  if (view === "S") return <div data-t="insignias-poke" style={{ ...f, fontSize: 7, color: "#888", textAlign: "center" }}>+{vs.length}</div>;
  const lista = view === "lista", max = view === "M" ? 3 : lista ? 6 : 8, px = view === "L" || view === "XL" ? 9 : lista ? 8 : 7, own = tengo || new Set();
  return (
    <div data-t="insignias-poke" style={{ display: "flex", flexWrap: "wrap", gap: lista ? 3 : 2, justifyContent: lista ? "flex-start" : "center", marginTop: lista ? 0 : 3 }}>
      {vs.slice(0, max).map(v => <Insignia key={v.key} v={v} tengo={own.has(v.key)} px={px} />)}
      {vs.length > max && <span style={{ ...f, fontSize: 8, color: "#777" }}>+{vs.length - max}</span>}
    </div>);
}

// Casilla «la tengo» de una variante: decide la acción (lib/variantes-filas.mjs → accionCasilla) y pregunta solo cuando hace falta.
export function marcarConPreguntas(filas, v, onMarcar) {
  const acc = accionCasilla(filas, v.key);
  if (acc === "quitar") { if (window.confirm("¿Quitar esta variante? Si es un ejemplar aparte se borra con su historial.")) onMarcar(v, "quitar"); return; }
  const detalle = v.etiqueta || "";
  if (acc === "preguntar") {
    if (window.confirm("Ya tienes esta carta sin variante asignada.\n\nAceptar = ES esta variante (la carta que ya tengo).\nCancelar = es OTRO ejemplar (se suma aparte).")) onMarcar(v, "asignar");
    else onMarcar(v, "agregar", pedirCosto(detalle));
    return;
  }
  onMarcar(v, "agregar", pedirCosto(detalle));   // ejemplar nuevo: se pregunta el costo (issue #50)
}

// Franja de variantes de la ficha, la MISMA de Yu-Gi-Oh!/Digimon (FranjaVariantes): casilla «la tengo» por variante (se pueden marcar varias; cada
// una es su propio ejemplar, ver lib/variantes-filas.mjs), y tocar la variante la selecciona (cambia precio, métricas y gráfico).
// `vs` ya viene leído (undefined = cargando, [] = la carta no tiene varias); `filas` = las filas de esa carta en esa carpeta (la base y sus
// variantes); `onMarcar(v, accion)` con accion "agregar" | "asignar" | "quitar"; sin `onMarcar` las casillas no hacen nada.
export function PanelVariantesPokemon({ vs, filas, selKey, onSel, onMarcar }) {
  if (vs === undefined) return <div data-t="variantes-poke" style={{ ...f, fontSize: 10, color: "#555", padding: "4px 0" }}>buscando variantes…</div>;
  if (!vs.length) return null;
  const hs = filas || [];
  const tiene = key => { const fl = filaDeVariante(hs, key); return !!fl && filaTiene(fl); };
  const alternar = v => { if (onMarcar) marcarConPreguntas(hs, v, onMarcar); };
  return (
    <div data-t="variantes-poke" style={{ flex: "none", marginTop: 4 }}>
      <FranjaVariantes vs={vs} selKey={selKey} onSel={onSel} tiene={tiene} onToggle={alternar}
        nota={`${onMarcar ? "cada variante que marcas es su propio ejemplar, con costo, historial y gráfico propios · " : ""}precio inicial del catálogo semanal de tcgcsv; el bot lo actualiza cada día`} />
    </div>);
}

// «¿Qué versión es?» al agregar una carta: solo aparece si la carta tiene varias variantes (holo, reverse, Poké Ball, sellos de liga/prerelease/Prize Pack…).
// Parte con la versión base marcada (Normal, si no la primera de acabado) para que se vea la elección; `onChange(v)` entrega la variante elegida (o null).
const ordenAcabado = sub => ({ normal: 0, holofoil: 1, "reverse holofoil": 2 }[String(sub || "").toLowerCase()] ?? 9);
export const varianteBase = vs => { const propias = (vs || []).filter(v => !v.esSello && v.tipo !== "patron"); return [...(propias.length ? propias : vs || [])].sort((a, b) => ordenAcabado(a.sub) - ordenAcabado(b.sub))[0] || null; };   // Normal, si no Holo, si no Reverse
export function SelectorVariantePoke({ set, number, name, valor, onChange, claro = false }) {
  const vs = useVariantesPokemon(set, number, name);
  const [elegido, setElegido] = useState(false);
  useEffect(() => { if (Array.isArray(vs) && vs.length > 1 && !valor && !elegido) onChange(varianteBase(vs)); }, [vs]);   // eslint-disable-line
  useEffect(() => { if (Array.isArray(vs) && vs.length < 2 && valor) onChange(null); }, [vs]);                              // eslint-disable-line
  if (!Array.isArray(vs) || vs.length < 2) return null;
  const tx = claro ? "#222" : "#ddd", sub = claro ? "#888" : "#777", bg = claro ? "#f4f4f4" : "#151515", bd = claro ? "#ddd" : "#262626", sel = claro ? "#e3f1e8" : "#12301f", selBd = "#2e7d52";
  return (
    <div data-t="selector-variante" style={{ marginBottom: 12 }}>
      <div style={{ ...f, fontSize: 10, color: sub, marginBottom: 6 }}>¿Qué versión es? <span style={{ color: "#c9a227" }}>({vs.length} disponibles)</span></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 190, overflowY: "auto" }}>
        {vs.map(v => { const act = valor && valor.key === v.key; return (
          <div key={v.key + (v.grupoSello || "")} data-t="variante-opcion" data-activa={act ? "1" : "0"} onClick={() => { setElegido(true); onChange(v); }}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 9px", borderRadius: 9, background: act ? sel : bg, border: `1px solid ${act ? selBd : bd}`, cursor: "pointer" }}>
            <span style={{ ...f, fontSize: 12, color: v.color, width: 16, textAlign: "center" }}>{v.icono}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...f, fontSize: 12, color: tx, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.etiqueta}</div>
              {v.grupoSello && <div style={{ ...f, fontSize: 9, color: sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.grupoSello}</div>}
            </div>
            <span style={{ ...cv, fontSize: 15, fontWeight: 700, color: v.market != null ? "#5c9cff" : "#888" }}>{v.market != null ? fmtUSD(v.market) : "—"}</span>
            <span style={{ ...f, fontSize: 13, color: act ? selBd : "#bbb" }}>{act ? "●" : "○"}</span>
          </div>); })}
      </div>
    </div>);
}
