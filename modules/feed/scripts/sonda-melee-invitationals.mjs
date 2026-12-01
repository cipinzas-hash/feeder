// sonda-melee-invitationals.mjs (#46) -- SOLO LECTURA. Los invitationals tienen pocos entrants (16-64) y el corte por entrants de la cola los deja afuera.
// Busca por nombre las marcas que corresponden a super majors y devuelve slug, fecha, entrants y top 8 para sumarlos a la cola.
import { writeFile, mkdir } from "node:fs/promises";
const KEY = process.env.STARTGG_API_KEY;
const dormir = ms => new Promise(r => setTimeout(r, ms));
const DESDE = Math.floor(Date.UTC(2020, 1, 1) / 1000), HASTA = Math.floor(Date.UTC(2026, 4, 29) / 1000);
const NOMBRES = ["Smash Summit", "Ludwig Smash Invitational", "Slippi Champions League", "Smash World Tour Championship", "Moonlight", "Heatwave"];
const errores = [];
async function gql(query, variables) {
  for (let i = 1; i <= 4; i++) {
    try {
      const res = await fetch("https://api.start.gg/gql/alpha", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ query, variables }) });
      const j = JSON.parse(await res.text()); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 300));
      await dormir(900); return j.data;
    } catch (e) { if (i === 4) { errores.push(e.message); return null; } await dormir(2500 * i); }
  }
}
const Q = `query($page:Int!,$n:String,$a:Timestamp,$b:Timestamp){ tournaments(query:{page:$page,perPage:40,sortBy:"startAt asc",filter:{name:$n,videogameIds:[1],afterDate:$a,beforeDate:$b,past:true}}){
  pageInfo{ totalPages } nodes{ name slug startAt isOnline numAttendees events(filter:{videogameId:[1]}){ id slug name numEntrants teamRosterSize{ maxPlayers } } } } }`;
const QTOP = `query($id:ID!){ event(id:$id){ standings(query:{page:1,perPage:8,sortBy:"standing"}){ nodes{ placement entrant{ name } } } } }`;
const out = [], vistos = new Set();
// La búsqueda por nombre de start.gg es difusa ("Smash Summit" trae todo lo que diga "smash"): se recorre por trimestres, para no toparse con el
// límite de resultados, y el nombre se vuelve a filtrar acá con una expresión exacta.
const EXACTO = /^(the )?smash summit( \d+)?\b|^ludwig .*(invitational|championship series)|smash world tour (championship|finals)|^slippi champions league.*(finals|major)/i;
const trimestres = [];
for (let y = 2020; y <= 2026; y++) for (let q = 0; q < 4; q++) {
  const a = Date.UTC(y, q * 3 + (y === 2020 && q === 0 ? 1 : 0), 1) / 1000, b = Math.min(Date.UTC(y, q * 3 + 3, 1) / 1000 - 1, HASTA);
  if (a < HASTA) trimestres.push([a, b]);
}
for (const n of ["Smash Summit", "Ludwig", "Smash World Tour"]) {
  for (const [a, b] of trimestres) {
    let page = 1, total = 1;
    while (page <= total && page <= 8) {
      const d = await gql(Q, { page, n, a, b }); if (!d) break;
      total = d.tournaments.pageInfo.totalPages || 1;
      for (const t of d.tournaments.nodes) {
        if (!EXACTO.test(t.name) || vistos.has(t.slug)) continue; vistos.add(t.slug);
        const singles = (t.events || []).filter(e => !e.teamRosterSize && e.numEntrants && /melee|singles/i.test(e.slug + e.name)).sort((x, y) => y.numEntrants - x.numEntrants)[0];
        if (!singles) continue;
        const top = await gql(QTOP, { id: singles.id });
        out.push({ buscado: n, nombre: t.name, slug: t.slug, startAt: new Date(t.startAt * 1000).toISOString().slice(0, 10), online: !!t.isOnline, evento: singles.slug, eventos: (t.events || []).map(e => `${e.slug.split("/event/")[1]}:${e.numEntrants}`), entrants: singles.numEntrants, top8: (top?.event?.standings?.nodes || []).map(x => `${x.placement}. ${x.entrant?.name}`) });
      }
      page++;
    }
  }
  console.log(`${n}: ${out.filter(o => o.buscado === n).length}`);
}
await mkdir(new URL("../../../docs/", import.meta.url), { recursive: true });
await writeFile(new URL("../../../docs/sonda-melee-invitationals.json", import.meta.url), JSON.stringify({ generadoEn: new Date().toISOString(), errores, torneos: out }, null, 1));
