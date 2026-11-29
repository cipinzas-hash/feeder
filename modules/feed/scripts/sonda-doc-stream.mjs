// sonda-doc-stream.mjs (#46) -- SOLO LECTURA. ¿Se puede ubicar un set de Dr. Mario dentro del VOD completo de un stream?
// Para cada torneo archivado con canal de producción mira: (A) start.gg: de cada set, si trae hora de inicio/fin, stream y estación;
// (B) YouTube: los VODs largos del canal en esa ventana, con su hora real de inicio (liveStreamingDetails). Con eso calcula, para los sets
// de Dr. Mario, en qué VOD caerían y a qué segundo. Escribe docs/sonda-doc-stream.json y .md; no toca datos de la app.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { PRODUCTION_CHANNELS } from "./build-melee.mjs";
const SG = process.env.STARTGG_API_KEY, YT = process.env.YOUTUBE_API_KEY;
const dormir = ms => new Promise(r => setTimeout(r, ms));
const salida = { generadoEn: new Date().toISOString(), torneos: [], errores: [] };
async function gql(query, variables) {
  for (let i = 1; i <= 4; i++) {
    try {
      const res = await fetch("https://api.start.gg/gql/alpha", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${SG}` }, body: JSON.stringify({ query, variables }) });
      const j = JSON.parse(await res.text());
      if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 400));
      await dormir(900); return j.data;
    } catch (e) { if (i === 4) throw e; await dormir(2500 * i); }
  }
}
const yt = async (ruta, params) => {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${ruta}`); for (const [k, v] of Object.entries({ ...params, key: YT })) u.searchParams.set(k, v);
  const res = await fetch(u); const j = await res.json(); if (j.error) throw new Error(j.error.message); return j;
};
const durSeg = iso => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || ""); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const limpiar = n => { const i = (n || "").lastIndexOf("|"); return (i === -1 ? n : n.slice(i + 1) || "").trim(); };

const melee = JSON.parse(await readFile(new URL("../data/melee.json", import.meta.url), "utf-8"));
const archivos = (melee.categories?.[0]?.items || []).filter(i => i.esArchivo);
const docNombres = new Set(archivos.flatMap(a => (a.docClips || []).flatMap(c => [limpiar(c.ganador.nombre), limpiar(c.perdedor.nombre)])).map(n => n.toLowerCase()));

const QSTREAM = `query($slug:String,$page:Int!){ event(slug:$slug){ id startAt tournament{ streams{ streamName streamSource } }
  sets(page:$page,perPage:30,sortType:STANDARD){ pageInfo{ totalPages } nodes{ id fullRoundText state startedAt completedAt stream{ streamName streamSource } station{ number } slots{ entrant{ name } } } } } }`;
const QBASE = QSTREAM.replace("stream{ streamName streamSource } station{ number } ", "");

for (const a of archivos) {
  const m = /tournament\/([^/]+)\/event\/([^/]+)/.exec(a.link || a.url || a.bracketUrl || "");
  if (!m) continue;
  const slug = `tournament/${m[1]}/event/${m[2]}`;
  const canal = PRODUCTION_CHANNELS.find(c => c.re.test(a.source || ""));
  const r = { torneo: a.source, slug, canal: canal?.producer || null, startAt: a.startAt || null };
  try {
    // --- (A) start.gg
    let q = QSTREAM, conStream = true, sets = [], page = 1, total = 1, evento = null;
    while (page <= total && page <= 80) {
      let d;
      try { d = await gql(q, { slug, page }); }
      catch (e) { if (conStream && /stream|station|Cannot query field/i.test(e.message)) { conStream = false; q = QBASE; r.aviso = `el esquema rechazó stream/station: ${e.message.slice(0, 160)}`; continue; } throw e; }
      evento = d.event; total = d.event.sets.pageInfo.totalPages || 1; sets.push(...d.event.sets.nodes); page++;
    }
    r.startAt ||= evento?.startAt; r.streamsDelTorneo = evento?.tournament?.streams || [];
    const comp = sets.filter(s => s.state === 3 || s.completedAt);
    const con = f => comp.filter(f).length;
    r.sets = { total: sets.length, completos: comp.length, conInicio: con(s => s.startedAt), conFin: con(s => s.completedAt), conStream: con(s => s.stream), conEstacion: con(s => s.station) };
    r.streamsEnSets = Object.entries(comp.filter(s => s.stream).reduce((o, s) => { const k = `${s.stream.streamSource}:${s.stream.streamName}`; o[k] = (o[k] || 0) + 1; return o; }, {}));
    const ts = comp.map(s => s.startedAt).filter(Boolean); r.rangoInicios = ts.length ? [new Date(Math.min(...ts) * 1000).toISOString(), new Date(Math.max(...ts) * 1000).toISOString()] : null;
    r.setsDoc = comp.filter(s => (s.slots || []).some(x => docNombres.has(limpiar(x.entrant?.name).toLowerCase()))).map(s => ({
      ronda: s.fullRoundText, jugadores: (s.slots || []).map(x => x.entrant?.name), inicio: s.startedAt ? new Date(s.startedAt * 1000).toISOString() : null,
      fin: s.completedAt ? new Date(s.completedAt * 1000).toISOString() : null, stream: s.stream ? `${s.stream.streamSource}:${s.stream.streamName}` : null, estacion: s.station?.number ?? null }));
    // --- (B) YouTube
    if (YT && canal && r.startAt) {
      const ini = new Date((r.startAt - 86400000 / 1000) * 1000).toISOString(), fin = new Date((r.startAt + 12 * 86400) * 1000).toISOString();
      const busq = await yt("search", { part: "snippet", channelId: canal.channelId, type: "video", publishedAfter: ini, publishedBefore: fin, maxResults: 50, order: "date" });
      const ids = (busq.items || []).map(i => i.id.videoId).join(",");
      const det = ids ? await yt("videos", { part: "contentDetails,liveStreamingDetails,snippet", id: ids }) : { items: [] };
      const vods = det.items.map(v => ({ id: v.id, titulo: v.snippet.title, seg: durSeg(v.contentDetails.duration), inicioReal: v.liveStreamingDetails?.actualStartTime || null, finReal: v.liveStreamingDetails?.actualEndTime || null }));
      r.videosCanal = { buscados: vods.length, largos: vods.filter(v => v.seg >= 2700).sort((x, y) => (x.inicioReal || "").localeCompare(y.inicioReal || "")) };
      // calce: ¿en qué VOD largo cae cada set de Dr. Mario y a qué segundo?
      for (const s of r.setsDoc) {
        if (!s.inicio) continue; const t = Date.parse(s.inicio);
        const v = r.videosCanal.largos.find(v => v.inicioReal && v.finReal && t >= Date.parse(v.inicioReal) && t <= Date.parse(v.finReal));
        if (v) s.calce = { videoId: v.id, titulo: v.titulo, segundo: Math.round((t - Date.parse(v.inicioReal)) / 1000) };
      }
    }
  } catch (e) { r.error = e.message.slice(0, 300); salida.errores.push(`${a.source}: ${e.message.slice(0, 200)}`); }
  salida.torneos.push(r); console.log(`${a.source}: ${JSON.stringify(r.sets)} doc=${r.setsDoc?.length ?? "?"} calzan=${(r.setsDoc || []).filter(s => s.calce).length}`);
}
await mkdir(new URL("../../../docs/", import.meta.url), { recursive: true });
await writeFile(new URL("../../../docs/sonda-doc-stream.json", import.meta.url), JSON.stringify(salida, null, 1));
await writeFile(new URL("../../../docs/sonda-doc-stream.md", import.meta.url), `# Sonda Doc + stream\n\n${salida.torneos.map(t => `- ${t.torneo}: ${JSON.stringify(t.sets)} · sets Doc ${t.setsDoc?.length ?? "?"} · con calce ${(t.setsDoc || []).filter(s => s.calce).length}${t.aviso ? ` · AVISO ${t.aviso}` : ""}${t.error ? ` · ERROR ${t.error}` : ""}`).join("\n")}\n`);
