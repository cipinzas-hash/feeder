// Permisos de Angst Kids contra un GitHub simulado.
import assert from "node:assert/strict";
import fs from "node:fs";
const src = fs.readFileSync("cloudflare-worker/angst-sync.js", "utf8");
const worker = (await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"))).default;
const files = {};
globalThis.fetch = async (u, o = {}) => {
  const p = new URL(u).pathname.split("/contents/")[1];
  if (o.method === "PUT") {
    const b = JSON.parse(o.body);
    if (files[p] && files[p].sha !== b.sha) return new Response("", { status: 409 });
    files[p] = { content: b.content, sha: String(Math.random()) };
    return new Response("{}");
  }
  return files[p] ? Response.json({ encoding: "base64", ...files[p] }) : new Response("", { status: 404 });
};
const env = { AUTH_SECRET: "admin", GITHUB_PAT: "x" };
const call = (ruta, auth, body) => worker.fetch(new Request("https://w" + ruta, { method: body ? "POST" : "GET", headers: auth ? { "X-Angst-Auth": auth } : {}, body: body && JSON.stringify(body) }), env);
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());

assert.equal((await call("/kids/admin/usuario", "mal", { usuario: "uno", pin: "123456" })).status, 401);
for (const u of ["uno", "dos"]) assert.equal((await call("/kids/admin/usuario", "admin", { usuario: u, pin: "123456" })).status, 200);
const { token } = await (await call("/kids/login", null, { usuario: "uno", pin: "123456" })).json();
assert.ok(token);
assert.equal((await call("/kids/archivo", token, { path: `dias/${hoy}.json`, payload: { a: 1 } })).status, 200);
assert.ok(files[`kids/uno/dias/${hoy}.json`]);
assert.equal((await call(`/kids/archivo?path=dias/${hoy}.json`, token)).status, 200);
for (const path of ["../dos/semana.json", "../../state-backup.json", "_usuarios.json"]) assert.equal((await call("/kids/archivo?path=" + path, token)).status, 403);
for (const path of ["config.json", "semana.json", "dias/2020-01-01.json"]) assert.equal((await call("/kids/archivo", token, { path, payload: {} })).status, 403);
assert.equal((await call("/?path=state-backup.json", token)).status, 401, "el token de niño no abre la ruta del adulto");
for (let i = 0; i < 5; i++) assert.equal((await call("/kids/login", null, { usuario: "dos", pin: "000000" })).status, 401);
assert.equal((await call("/kids/login", null, { usuario: "dos", pin: "123456" })).status, 429);
await call("/kids/admin/usuario", "admin", { usuario: "uno", pin: "654321" });
assert.equal((await call(`/kids/archivo?path=semana.json`, token)).status, 401, "cambiar el PIN cierra la sesión");
assert.equal((await call("/kids/admin/semana", token, { eventos: [] })).status, 401);
assert.equal((await call("/kids/admin/semana", "admin", { eventos: [{ date: hoy, summary: "x" }] })).status, 200);
assert.ok(files["kids/uno/semana.json"] && files["kids/dos/semana.json"]);
assert.equal((await call("/kids/admin/resumen", token)).status, 401);
const { hijos } = await (await call("/kids/admin/resumen", "admin")).json();
assert.equal(hijos.find(x => x.usuario === "uno").fecha, hoy);
assert.equal((await call("/kids/admin/revision", "admin", { usuario: "uno", fecha: hoy, tipo: "orden" })).status, 200);
const { pendientes } = await import("../modules/manager/atencion.mjs");
assert.deepEqual(pendientes([{ usuario: "uno", fecha: hoy, dia: { cama: true, orden: true, dolor: "guata", ultimoBano: "2026-01-01" }, revision: { orden: true } }], "2026-01-04").map(p => p.tipo), ["dolor", "bano"]);
console.log("OK kids-worker");
