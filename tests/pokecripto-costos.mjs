// Issue #50: costo de compra. Correr: node tests/pokecripto-costos.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leerCosto, sinCosto, pendientesDeCosto, responderCostos } from "../modules/pokecripto/lib/costos.mjs";
import { aplicarVariantePoke } from "../modules/pokecripto/lib/variantes-filas.mjs";
import { aplicarMarca } from "../modules/pokecripto/lib/juegos.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const hoy = "2026-12-15";

t("leerCosto: coma, $, vacío y basura", () => {
  assert.equal(leerCosto("8,50"), 8.5); assert.equal(leerCosto(" $12 "), 12); assert.equal(leerCosto("0"), 0);
  assert.equal(leerCosto(""), null); assert.equal(leerCosto(null), null);
  assert.ok(Number.isNaN(leerCosto("abc"))); assert.ok(Number.isNaN(leerCosto("-3"))); assert.ok(Number.isNaN(leerCosto("1.234")));
});

const v = { key: "100|Holofoil", pid: 100, sub: "Holofoil", etiqueta: "Holo", tipo: "acabado", market: 5, low: 4, high: 6, grupoId: 1 };
const hunting = { id: "a", cardId: "set-1", name: "Carta", set: "Set", number: "1", carpeta: "Cambio", estado: "hunting", cantidad: 1, costoUSD: 0, priceHistory: [] };

t("marcar una carta en seguimiento con costo: la promueve con ese costo y queda preguntada", () => {
  const r = aplicarVariantePoke([hunting], { fila: hunting, v, accion: "agregar", hoy, costo: 7.5 });
  assert.equal(r[0].estado, "en_mano"); assert.equal(r[0].costoUSD, 7.5); assert.equal(r[0].costoPreguntado, true);
});
t("sin respuesta (vacío/Cancelar) la marca igual, sin costo ni bandera: queda en pendientes", () => {
  const r = aplicarVariantePoke([hunting], { fila: hunting, v, accion: "agregar", hoy });
  assert.equal(r[0].estado, "en_mano"); assert.equal(r[0].costoUSD, 0); assert.equal(r[0].costoPreguntado, undefined);
  assert.equal(pendientesDeCosto(r).length, 1);
});
t("ejemplar nuevo («es OTRO»): costo propio, la otra fila no se toca", () => {
  const mia = { ...hunting, estado: "en_mano", costoUSD: 3, costoPreguntado: true };
  const r = aplicarVariantePoke([mia], { fila: mia, v, accion: "agregar", hoy, costo: 0 });
  assert.equal(r.length, 2); assert.equal(r[0].costoUSD, 3);
  assert.equal(r[1].costoUSD, 0); assert.equal(r[1].costoPreguntado, true, "0 = regalo: se respondió");
});
t("asignar («ES esta variante») no cambia el costo que ya tenía", () => {
  const mia = { ...hunting, estado: "en_mano", costoUSD: 9, costoPreguntado: true };
  const r = aplicarVariantePoke([mia], { fila: mia, v, accion: "asignar", hoy, costo: 1 });
  assert.equal(r[0].costoUSD, 9);
});

t("pendientes: solo las que tengo, sin costo y sin preguntar", () => {
  const inv = [{ id: "1", estado: "en_mano", costoUSD: 0 }, { id: "2", estado: "hunting", costoUSD: 0 }, { id: "3", estado: "a_la_venta", costoUSD: 4 },
    { id: "4", estado: "sin_publicar", costoUSD: 0, costoPreguntado: true }, { id: "5", estado: "vendida", costoUSD: 0 }, { id: "6", estado: "sin_publicar" }];
  assert.deepEqual(pendientesDeCosto(inv).map(f => f.id), ["1", "6"]);
  assert.equal(sinCosto(inv[1]), false);
});
t("responder: costo, 0 y saltar sacan la carta de pendientes para siempre", () => {
  const inv = [{ id: "1", estado: "en_mano" }, { id: "2", estado: "en_mano" }, { id: "3", estado: "en_mano" }, { id: "4", estado: "en_mano" }];
  const r = responderCostos(inv, [{ id: "1", costo: 12.5 }, { id: "2", costo: 0 }, { id: "3", costo: null }]);
  assert.equal(r[0].costoUSD, 12.5); assert.equal(r[1].costoUSD, undefined); assert.equal(r[2].costoUSD, undefined);
  assert.deepEqual(pendientesDeCosto(r).map(f => f.id), ["4"]);
  assert.equal(responderCostos(inv, []), inv, "sin respuestas devuelve el mismo arreglo");
});

const datos = JSON.parse(readFileSync(new URL("../modules/feed/data/tcgcrypto-yugioh.json", import.meta.url)));
const carta = datos.cartas[0], col = { id: "carpeta:Para cambio", nombre: "Para cambio" };
t("Yu-Gi-Oh!/Digimon: marcar con costo guarda el costo y la bandera; con 0 también", () => {
  const a = aplicarMarca([], { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { c: 1, cu: 8, cp: 1 }, hoy, forzar: true })[0];
  assert.equal(a.costoUSD, 8); assert.equal(a.costoPreguntado, true);
  const b = aplicarMarca([], { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { c: 1, cp: 1 }, hoy, forzar: true })[0];
  assert.equal(b.costoUSD, 0); assert.equal(b.costoPreguntado, true);
  const c = aplicarMarca([], { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { c: 1 }, hoy, forzar: true })[0];
  assert.equal(c.costoPreguntado, undefined); assert.equal(pendientesDeCosto([c]).length, 1);
});
t("la bandera sobrevive a editar la fila después", () => {
  const a = aplicarMarca([], { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { c: 1, cp: 1 }, hoy, forzar: true });
  const b = aplicarMarca(a, { juego: "yugioh", datos, col, k: carta.k, vkey: null, parche: { q: 2 }, hoy });
  assert.equal(b[0].costoPreguntado, true);
});
console.log(`${n} pruebas`);
// ── Price Watch no pide costo; la foto sale del producto cotizado ──
const { esPriceWatch } = await import("../modules/pokecripto/lib/costos.mjs");
const { pidDeFila, urlsMiniDeFila, fotoHdDeFila } = await import("../modules/pokecripto/lib/imagen-variante.mjs");
t("Price Watch nunca está en pendientes, aunque la fila figure en_mano", () => {
  const pw = { id: "w", estado: "en_mano", costoUSD: 0, carpeta: "Price Watch", juego: "yugioh" };
  assert.equal(esPriceWatch(pw), true); assert.equal(pendientesDeCosto([pw, { ...pw, id: "x", carpeta: "Eldlich" }]).length, 1);
});
t("foto: variante, producto cotizado (precioProd) o la de siempre", () => {
  const base = { image: "https://images.pokemontcg.io/sv8pt5/14.png", imageHd: "https://images.pokemontcg.io/sv8pt5/14_hires.png" };
  assert.equal(pidDeFila({ ...base, tcgcsvPid: 648637 }), 648637);
  assert.equal(pidDeFila({ ...base, precioProd: "648637|Holofoil" }), 648637);
  assert.equal(pidDeFila(base), null);
  assert.match(urlsMiniDeFila({ ...base, precioProd: "648637|Holofoil" })[0], /648637_200w\.jpg$/);
  assert.equal(urlsMiniDeFila(base)[0], base.image);
  assert.match(fotoHdDeFila({ ...base, precioProd: "648637|Holofoil" }), /648637/);
  assert.equal(fotoHdDeFila(base), base.imageHd);
  assert.ok(urlsMiniDeFila({ ...base, precioProd: "648637|Holofoil" }).includes(base.image), "queda la foto vieja como respaldo");
});
console.log(`${n} pruebas`);
