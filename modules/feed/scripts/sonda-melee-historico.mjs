// sonda-melee-historico.mjs (#46) -- SOLO LECTURA.
// Lista los torneos de Melee desde feb-2020 (después de Genesis 7) con su cantidad de entrants en singles y, para los grandes, el top 8
// final, para calibrar el criterio de "major / super major" de la puesta al día. Marca cuáles estuvieron en meleemajors.gg (jun-2024 en adelante;
// el criterio actual de Melee) para ver qué corte de entrants los reproduce. Escribe docs/sonda-melee-historico.json y .md; no toca datos de la app.
import { writeFile, mkdir } from "node:fs/promises";
const KEY = process.env.STARTGG_API_KEY;
const EP = "https://api.start.gg/gql/alpha";
const MM = new Set(["tipped-off-15-connected-1", "ceo-2024-6", "warehouse-war-4", "supernova-2024", "eggdog-invitational", "don-t-park-on-the-grass-2024", "s-factor-11", "riptide-2024-5", "wavelength-2024", "luminosity-makes-moves-miami-2024", "galint-melee-open-2024", "pataka-esports-festival", "the-function-4-brooklan", "nounsvitational-2024", "platfight-gaming-championships", "genesis-x2", "tango-a-doubles-major", "battle-of-bc-7-6", "full-bloom-2025", "unranked", "eugenebound-3", "smash-camp-2025", "nouns-bowl-2025", "combo-breaker-2025", "tipped-off-16-safari", "ceo-2025-6", "get-on-my-level-forever-canadian-fighting-game-championships", "collision-2025-8", "riptide-2025-4", "full-house-2025", "supernova-2025", "fast-fall-2025", "qu-becup-2025", "luminosity-makes-moves-miami-2025-1", "kill-roy-volume-9", "genesis-x3", "nounsvitational-2025-tokyo", "get-on-my-level-2026-canadian-fighting-game-championships", "pat-s-house-5", "smash-camp-heartlands", "out-of-the-blue-5", "battle-of-bc-8-7", "sapf-2", "altitude-sickness-3", "ceo-2026", "tipped-off-17-haunted", "full-house-siege", "riptide-2026-4", "supernova-2026", "port-priority-dx", "platfight-gaming-championships-2026", "taking-back-tampa-the-movie", "genesis-x4", "somnio-noctem-2", "zenkoku-taikai-5-ultimate-chapter"]);
const DESDE = Math.floor(new Date("2020-02-01T00:00:00Z").getTime() / 1000);
const HASTA = Math.floor(Date.now() / 1000);
const dormir = ms => new Promise(r => setTimeout(r, ms));
const errores = [];
async function gql(query, variables, intentos = 4) {
  for (let i = 1; i <= intentos; i++) {
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 30000);
      const res = await fetch(EP, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ query, variables }), signal: c.signal });
      clearTimeout(t);
      const txt = await res.text();
      let j; try { j = JSON.parse(txt); } catch { throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`); }
      if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300));
      await dormir(900);
      return j.data;
    } catch (e) { if (i === intentos) { errores.push(`${e.message}`); return null; } await dormir(3000 * i); }
  }
}
const Q = `query($page:Int!,$a:Timestamp,$b:Timestamp){ tournaments(query:{page:$page,perPage:50,sortBy:"startAt asc",filter:{videogameIds:[1],afterDate:$a,beforeDate:$b,past:true}}){
  pageInfo{ totalPages } nodes{ id name slug startAt countryCode isOnline numAttendees events(filter:{videogameId:[1]}){ id name slug numEntrants state teamRosterSize{ maxPlayers } } } } }`;
const QTOP = `query($id:ID!){ event(id:$id){ standings(query:{page:1,perPage:8,sortBy:"standing"}){ nodes{ placement entrant{ name } } } } }`;
const torneos = [];
const vistos = new Set();
// start.gg no deja paginar más allá del resultado 10.000 de una consulta: se recorre mes a mes para que cada ventana quede por debajo.
const meses = [];
for (let d = new Date(Date.UTC(2020, 1, 1)); d.getTime() / 1000 < HASTA; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
  const fin = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  meses.push([Math.floor(d.getTime() / 1000), Math.min(Math.floor(fin.getTime() / 1000) - 1, HASTA)]);
}
for (const [a, b] of meses) {
  let page = 1, totalPages = 1;
  while (page <= totalPages && page <= 60) {
    const d = await gql(Q, { page, a, b });
    if (!d) { page++; continue; }
    totalPages = d.tournaments.pageInfo.totalPages || 1;
    for (const t of d.tournaments.nodes) {
      if (vistos.has(t.slug)) continue; vistos.add(t.slug);
      const singles = (t.events || []).filter(e => !e.teamRosterSize && e.numEntrants).sort((x, y) => y.numEntrants - x.numEntrants)[0];
      if (!singles || singles.numEntrants < 100) continue;
      torneos.push({ nombre: t.name, slug: t.slug, startAt: new Date(t.startAt * 1000).toISOString().slice(0, 10), pais: t.countryCode, online: !!t.isOnline, asistentes: t.numAttendees, evento: singles.slug, eventoId: singles.id, entrants: singles.numEntrants, estado: singles.state, enMeleeMajors: MM.has(String(t.slug).replace(/^tournament\//, "")) });
    }
    page++;
  }
  console.log(`${new Date(a * 1000).toISOString().slice(0, 7)} -> ${torneos.length} torneos con >=100 entrants`);
}
// Top 8 final de los grandes (>=150 entrants), para juzgar a ojo cuántos top seeds de la época hubo.
for (const t of torneos.filter(t => t.entrants >= 150)) {
  const d = await gql(QTOP, { id: t.eventoId });
  t.top8 = (d?.event?.standings?.nodes || []).map(n => `${n.placement}. ${n.entrant?.name}`);
}
await mkdir(new URL("../../../docs/", import.meta.url), { recursive: true });
await writeFile(new URL("../../../docs/sonda-melee-historico.json", import.meta.url), JSON.stringify({ generadoEn: new Date().toISOString(), errores, torneos }, null, 1));
const porAnio = {}; for (const t of torneos) porAnio[t.startAt.slice(0, 4)] = (porAnio[t.startAt.slice(0, 4)] || 0) + 1;
const mm = torneos.filter(t => t.enMeleeMajors);
let md = `# Sonda de Melee histórico\n\nGenerado ${new Date().toISOString()}. Torneos con >=100 entrants en singles desde feb-2020: ${torneos.length}.\n\nPor año: ${JSON.stringify(porAnio)}\n\nEn meleemajors.gg (2024-2026): ${mm.length} de ${MM.size}. Entrants de esos: ${mm.map(t => t.entrants).sort((a, b) => a - b).join(", ")}\n\nErrores: ${errores.length}\n`;
await writeFile(new URL("../../../docs/sonda-melee-historico.md", import.meta.url), md);
console.log(md);
