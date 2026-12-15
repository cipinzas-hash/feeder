// Precios diarios pasados desde el archivo de tcgcsv (un .7z por día). `claves` = Set "categoría/grupo/pid|sub".
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ARCHIVO = process.env.ARCHIVO_BASE || "https://tcgcsv.com/archive/tcgplayer";
const UA = { "User-Agent": "angst-feed-bot (github.com/cipinzas-hash/feeder)" };
const dormir = ms => new Promise(r => setTimeout(r, ms));

export async function diasDelArchivo(desde, hasta, claves) {
  const grupos = new Set([...claves].map(k => k.split("/").slice(0, 2).join("/")));
  const out = new Map(), fallidos = [];
  for (let n = Date.parse(desde + "T12:00:00Z"); ; n += 864e5) {
    const fecha = new Date(n).toISOString().slice(0, 10);
    if (fecha >= hasta) break;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dia-"));
    try {
      let buf = null, error = "";
      for (let i = 1; i <= 4 && !buf; i++) {
        try {
          const r = await fetch(`${ARCHIVO}/prices-${fecha}.ppmd.7z`, { headers: UA, signal: AbortSignal.timeout(120000) });
          if (r.ok) buf = Buffer.from(await r.arrayBuffer());
          else { error = `HTTP ${r.status}`; if (r.status === 404) break; await dormir(20000 * i); }
        } catch (e) { error = e.message; await dormir(3000 * i); }
      }
      if (!buf) { fallidos.push(`${fecha}: ${error}`); continue; }
      fs.writeFileSync(path.join(dir, "a.7z"), buf);
      const x = spawnSync("7z", ["x", "-y", `-o${dir}/x`, path.join(dir, "a.7z")], { encoding: "utf-8", maxBuffer: 1 << 26 });
      if (x.status !== 0) { fallidos.push(`${fecha}: 7z`); continue; }
      const sub = fs.readdirSync(path.join(dir, "x")).find(s => /^\d{4}-\d{2}-\d{2}$/.test(s));
      for (const g of grupos) {
        const base = path.join(dir, "x", sub || "", g);
        const f = ["prices", "prices.json"].map(a => path.join(base, a)).find(a => fs.existsSync(a));
        if (!f) continue;
        for (const r of JSON.parse(fs.readFileSync(f, "utf-8")).results || []) {
          const k = `${g}/${r.productId}|${r.subTypeName || ""}`;
          if (claves.has(k) && r.marketPrice > 0) { if (!out.has(k)) out.set(k, {}); out.get(k)[fecha] = r.marketPrice; }
        }
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    await dormir(1500);
  }
  return { porClave: out, fallidos };
}
