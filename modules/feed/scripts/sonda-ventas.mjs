// Sonda de solo lectura: qué campos de precio y ventas devuelve tcgpricelookup.com con la clave actual. No escribe nada.
import { TCG_BASE } from "../../pokecripto/lib/pricing.mjs";
const headers = { "X-API-Key": process.env.TCG_API_KEY };
const nota = (t, m) => console.log(`::notice title=${t}::${String(m).slice(0, 3500).replace(/\n/g, " ")}`);
for (const q of ["charizard ex obsidian flames", "crobat chaos rising"]) {
  const r = await fetch(`${TCG_BASE}/cards/search?q=${encodeURIComponent(q)}&game=pokemon&limit=3`, { headers, signal: AbortSignal.timeout(15000) });
  if (!r.ok) { nota(q, `HTTP ${r.status} ${(await r.text()).slice(0, 300)}`); continue; }
  const j = await r.json();
  const c = (j.data || []).find(x => x?.prices) || (j.data || [])[0];
  nota(q, c ? JSON.stringify({ name: c.name, number: c.number, variant: c.variant, claves: Object.keys(c), prices: c.prices }) : "sin resultados");
}
