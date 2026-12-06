// lib/melee-canal.mjs -- emparejar los videos de sets de un torneo contra el LISTADO de subidas de un canal (puesta al día de Melee, #46).
//
// Por qué existe: search.list devuelve 25 resultados por relevancia y cuesta 100 unidades; un jugador con muchos videos (S2J) deja fuera el set buscado
// aunque el canal lo haya subido. Listar las subidas (playlistItems, 1 unidad por página de 50) es exhaustivo y casi no gasta cuota: el emparejamiento
// pasa a ser local, con las mismas guardas (ambos jugadores, título que nombra el torneo, ventana de publicación) más la ronda del set.
// Todo acá es puro o recibe `getJson` por parámetro, para probarlo sin red.

export const normalizar = s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const sinParentesis = t => (t || "").replace(/\([^)]*\)/g, " ");   // "(Fox)", "(Ice Climbers)": el personaje no es el nombre ("Ice" no debe coincidir con "Ice Climbers")

// Tags que cambian entre start.gg y el título del video (o entre épocas). Claves y valores ya normalizados.
const ALIAS = { mang0: ["mango"], mango: ["mang0"], n0ne: ["none"], faceroll: ["captain faceroll"], "captain faceroll": ["faceroll"] };

// Variantes con las que un jugador puede aparecer en un título: el tag sin sponsor ("Mango's Friend | Lucky" -> "lucky"), el nombre completo y los alias.
export function variantesDeNombre(nombre) {
  const base = nombre || "";
  const idx = base.lastIndexOf("|");
  const tag = idx === -1 ? base.trim() : base.slice(idx + 1).trim();
  const set = new Set();
  for (const n of [tag, base]) {
    const k = normalizar(n);
    if (!k) continue;
    set.add(k);
    for (const a of ALIAS[k] || []) set.add(normalizar(a));
  }
  return [...set];
}
const tituloTieneNombre = (tituloNorm, nombre) => variantesDeNombre(nombre).some(v => ` ${tituloNorm} `.includes(` ${v} `));

// Ronda en una forma comparable: "Winners Quarter-Final" == "Winners Quarters" == "WINNERS QUARTER FINALS". null = no se reconoce.
export function rondaCanonica(texto) {
  const t = normalizar(texto);
  if (!t) return null;
  if (/\bgrand finals? reset\b/.test(t)) return "GFR";
  if (/\bgrand finals?\b/.test(t)) return "GF";
  if (/\bwinners? finals?\b/.test(t)) return "WF";
  if (/\blosers? finals?\b/.test(t)) return "LF";
  if (/\bwinners? (semi ?finals?|semis)\b/.test(t)) return "WSF";
  if (/\blosers? (semi ?finals?|semis)\b/.test(t)) return "LSF";
  if (/\bwinners? (quarter ?finals?|quarters)\b/.test(t)) return "WQF";
  if (/\blosers? (quarter ?finals?|quarters)\b/.test(t)) return "LQF";
  let m = t.match(/\blosers? round (\d+)\b/);
  if (m) return `LR${m[1]}`;
  m = t.match(/\bwinners? round (\d+)\b/);
  if (m) return `WR${m[1]}`;
  return null;
}

// Elige, entre las subidas del canal ({ videoId, title, publishedAt }), el video del set `ganador vs perdedor` de la ronda `ronda`.
// Guardas: ambos nombres en el título; ventana de publicación; el título nombra el torneo (si exigirTorneo); no contradice la ronda; no ya asignado a otro set.
// Devuelve { item, score } o { item: null, resumen } con el conteo de por qué se descartó cada candidato (diagnóstico).
export function elegirDelListado(items, { ganador, perdedor, ronda, roundLabel, torneo, ventana, exigirTorneo, tituloNombraElTorneo, penalizar, excluir = new Set() }) {
  const querida = rondaCanonica(ronda) || rondaCanonica(roundLabel);
  const cuenta = { fueraDeVentana: 0, sinAmbos: 0, sinTorneo: 0, otraRonda: 0, yaAsignado: 0 };
  const parciales = [];   // títulos del torneo que nombran a UNO de los dos jugadores: si el video existe con otra grafía, se ve acá
  const candidatos = [];
  for (const it of items) {
    if (ventana && it.publishedAt && (it.publishedAt < ventana.after || it.publishedAt > ventana.before)) { cuenta.fueraDeVentana++; continue; }
    const t = normalizar(sinParentesis(it.title));
    const tieneG = tituloTieneNombre(t, ganador), tieneP = tituloTieneNombre(t, perdedor);
    if (!tieneG || !tieneP) {
      cuenta.sinAmbos++;
      if ((tieneG || tieneP) && parciales.length < 6 && (!exigirTorneo || tituloNombraElTorneo(it.title, torneo))) parciales.push(String(it.title).slice(0, 90));
      continue;
    }
    if (exigirTorneo && !tituloNombraElTorneo(it.title, torneo)) { cuenta.sinTorneo++; continue; }
    const enTitulo = rondaCanonica(it.title);
    if (enTitulo && querida && enTitulo !== querida) { cuenta.otraRonda++; continue; }   // mismos rivales en otra ronda (WF vs GF): no es este set
    if (excluir.has(it.videoId)) { cuenta.yaAsignado++; continue; }
    let score = 4;
    if (enTitulo && enTitulo === querida) score += 3;
    if (penalizar && penalizar.test(it.title)) score -= 3;
    if (score < 1) continue;
    candidatos.push({ item: it, score });
  }
  candidatos.sort((a, b) => b.score - a.score || String(a.item.publishedAt).localeCompare(String(b.item.publishedAt)));
  if (candidatos.length) return { item: candidatos[0].item, score: candidatos[0].score };
  const conteo = Object.entries(cuenta).filter(([, n]) => n).map(([k, n]) => `${k}=${n}`).join(" ") || "sin candidatos";
  return { item: null, resumen: parciales.length ? `${conteo}; títulos con solo uno de los dos: ${parciales.map(x => `"${x}"`).join(" | ")}` : conteo };
}

// ¿De qué canal(es) son estos videos? videos.list (1 unidad por 50 ids). Devuelve [{ channelId, votos }] de mayor a menor.
export async function canalDeVideos(ids, getJson, key) {
  const votos = new Map();
  const unicos = [...new Set((ids || []).filter(Boolean))];
  for (let i = 0; i < unicos.length; i += 50) {
    const d = await getJson(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${unicos.slice(i, i + 50).join(",")}&key=${key}`);
    if (d?.error) throw new Error(`YouTube API: ${d.error.message || JSON.stringify(d.error)}`);
    for (const v of d?.items || []) { const c = v.snippet?.channelId; if (c) votos.set(c, (votos.get(c) || 0) + 1); }
  }
  return [...votos.entries()].sort((a, b) => b[1] - a[1]).map(([channelId, n]) => ({ channelId, votos: n }));
}

// Subidas de un canal (lista "uploads" = UU + id sin "UC"), de la más nueva a la más vieja, hasta pasar `desde`. 1 unidad por página de 50.
// `completo`: se llegó al inicio de la ventana (o al fin de la lista), o sea que un video que no aparece NO está en el canal; false si se cortó por maxPaginas.
export async function listarSubidas(channelId, { desde = null, hasta = null, maxPaginas = 120 } = {}, getJson, key) {
  const playlistId = "UU" + String(channelId).slice(2);
  const items = [];
  let pageToken = "", paginas = 0, vistos = 0, masViejo = null, completo = false;
  while (paginas < maxPaginas) {
    const d = await getJson(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=50${pageToken ? `&pageToken=${pageToken}` : ""}&key=${key}`);
    if (d?.error) throw new Error(`YouTube API: ${d.error.message || JSON.stringify(d.error)}`);
    paginas++;
    const pagina = d?.items || [];
    for (const it of pagina) {
      const sn = it.snippet || {};
      const videoId = sn.resourceId?.videoId, publishedAt = sn.publishedAt || "";
      if (!videoId) continue;
      vistos++;
      masViejo = publishedAt || masViejo;
      if ((!desde || publishedAt >= desde) && (!hasta || publishedAt <= hasta)) items.push({ videoId, title: sn.title || "", publishedAt });
    }
    pageToken = d?.nextPageToken || "";
    if (!pageToken) { completo = true; break; }
    const primero = pagina[0]?.snippet?.publishedAt;
    if (desde && primero && primero < desde) { completo = true; break; }   // la página entera es anterior a la ventana: ya se vio todo lo que importa
  }
  return { items, paginas, vistos, completo, masViejo };
}
