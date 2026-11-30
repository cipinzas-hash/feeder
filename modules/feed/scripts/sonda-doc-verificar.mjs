// sonda-doc-verificar.mjs (#46) -- SOLO LECTURA. Prueba si Gemini puede CONFIRMAR, mirando el VOD de YouTube en el segundo candidato, que ahí se juega
// el set de Dr. Mario esperado (lee los tags del overlay y los personajes) y ubicar el segundo exacto. Candidatos: los sets Doc ya detectados cuya hora
// cae dentro de un VOD largo del canal (docs/sonda-doc-stream.json). Escribe docs/sonda-doc-verificar.json.
import { readFile, writeFile } from "node:fs/promises";
const SALIDA_URL = new URL("../../../docs/sonda-doc-verificar.json", import.meta.url);
const informe = { generadoEn: new Date().toISOString(), error: null, resultados: [] };
try {
const KEY = process.env.GEMINI_API_KEY;
const dormir = ms => new Promise(r => setTimeout(r, ms));
const lim = n => (n || "").split("|").pop().trim().toLowerCase();
const ds = JSON.parse(await readFile(new URL("../../../docs/sonda-doc-stream.json", import.meta.url), "utf-8"));
const melee = JSON.parse(await readFile(new URL("../data/melee.json", import.meta.url), "utf-8"));
const arch = Object.fromEntries((melee.categories?.[0]?.items || []).filter(i => i.esArchivo).map(i => [i.source, i]));
const MODELOS = ["gemini-3.1-flash-lite", "gemini-flash-latest", "gemini-3.5-flash"];
const candidatos = [];
for (const t of ds.torneos) for (const c of arch[t.torneo]?.docClips || []) {
  const g = lim(c.ganador.nombre), p = lim(c.perdedor.nombre);
  const s = (t.setsDoc || []).find(s => s.ronda === c.ronda && new Set((s.jugadores || []).map(lim)).size && [g, p].every(n => (s.jugadores || []).map(lim).includes(n)));
  if (s?.calce) candidatos.push({ torneo: t.torneo, ronda: c.ronda, ganador: c.ganador.nombre, perdedor: c.perdedor.nombre, pjG: c.ganador.pj, pjP: c.perdedor.pj, ...s.calce });
}
console.log(`${candidatos.length} candidatos`);
const resultados = informe.resultados;
for (const c of candidatos) {
  const ini = Math.max(0, c.segundo - 150), fin = c.segundo + 270;
  const prompt = `Este fragmento es un stream de torneo de Super Smash Bros. Melee. Busco el set entre "${c.ganador}" (personaje esperado: ${c.pjG || "?"}) y "${c.perdedor}" (${c.pjP || "?"}), ronda ${c.ronda} de ${c.torneo}. Mirá los tags/overlay (nombres de jugadores en pantalla) y los personajes. Respondé SOLO un JSON: {"set_visible": true|false, "jugadores_en_pantalla": ["..."], "personajes": ["..."], "segundo_relativo_inicio_del_set": numero|null, "confianza": "alta"|"media"|"baja", "nota": "una frase"}. "segundo_relativo_inicio_del_set" es el segundo, contado desde el inicio de ESTE fragmento, en que empieza el set buscado (null si no aparece).`;
  const r = { ...c, ventana: [ini, fin], intentos: [] };
  for (const modelo of MODELOS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${c.videoId}` }, video_metadata: { start_offset: `${ini}s`, end_offset: `${fin}s` } }, { text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: 600 } }),
      });
      const txt = await res.text();
      let j; try { j = JSON.parse(txt); } catch { j = null; }
      const salida = j?.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || null;
      r.intentos.push({ modelo, http: res.status, error: j?.error?.message?.slice(0, 200) || null, uso: j?.usageMetadata?.promptTokenCount ?? null });
      if (salida) { r.respuesta = salida; r.modelo = modelo; break; }
      if (res.status === 429) await dormir(30000);
    } catch (e) { r.intentos.push({ modelo, error: e.message.slice(0, 200) }); }
  }
  resultados.push(r); console.log(`${c.torneo} ${c.ronda} ${c.ganador} vs ${c.perdedor}: ${r.respuesta ? r.respuesta.slice(0, 200).replace(/\n/g, " ") : JSON.stringify(r.intentos)}`);
  await dormir(45000);   // respeta el límite de tokens por minuto del plan gratuito
}
} catch (e) { informe.error = String(e?.stack || e).slice(0, 1500); console.error(informe.error); }
await writeFile(SALIDA_URL, JSON.stringify(informe, null, 1));
