// Pruebas de la franja de variantes unificada (accionCasilla, claveInicial). Correr: node tests/pokecripto-variantes-franja.mjs
import assert from "node:assert/strict";
import { accionCasilla, claveInicial, filasDeColeccion, aplicarVariantePoke, hermanasDe } from "../modules/pokecripto/lib/variantes-filas.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const hoy = "2026-12-08";
const vs = [{ key: "1|Normal", pid: 1, sub: "Normal", etiqueta: "Normal", market: 1 }, { key: "2|Holofoil", pid: 2, sub: "Holofoil", etiqueta: "Holo", market: 3 }, { key: "3|Reverse Holofoil", pid: 3, sub: "Reverse Holofoil", etiqueta: "Reverse", market: 2 }];
const base = (extra = {}) => ({ id: "a", cardId: "sv1-10", name: "Carta", set: "Set", number: "10", carpeta: "MLP", estado: "hunting", cantidad: 1, ...extra });

t("casilla: sin nada mío o con la fila en hunting → agregar", () => {
  assert.equal(accionCasilla([], "1|Normal"), "agregar");
  assert.equal(accionCasilla([base()], "1|Normal"), "agregar");
});
t("casilla: tengo la carta de siempre sin variante → preguntar si es esta o es otro ejemplar", () => {
  assert.equal(accionCasilla([base({ estado: "sin_publicar" })], "2|Holofoil"), "preguntar");
});
t("casilla: ya tengo esa variante → quitar", () => {
  const f = base({ estado: "en_mano", tcgcsvKey: "2|Holofoil", variantePromovida: true });
  assert.equal(accionCasilla([f], "2|Holofoil"), "quitar");
  assert.equal(accionCasilla([f], "1|Normal"), "agregar");              // otra variante: agregar (la de siempre ya es holo)
});
t("varias variantes a la vez: cada una es su ejemplar y las casillas se marcan por separado", () => {
  let inv = [base()];
  inv = aplicarVariantePoke(inv, { fila: inv[0], v: vs[1], accion: "agregar", hoy });              // promueve la fila hunting
  inv = aplicarVariantePoke(inv, { fila: inv[0], v: vs[0], accion: "agregar", hoy });              // ejemplar extra
  inv = aplicarVariantePoke(inv, { fila: inv[0], v: vs[2], accion: "agregar", hoy });
  const hs = hermanasDe(inv, inv[0]);
  assert.equal(hs.length, 3);
  assert.deepEqual(hs.map(f => f.tcgcsvKey).sort(), ["1|Normal", "2|Holofoil", "3|Reverse Holofoil"]);
  for (const v of vs) assert.equal(accionCasilla(hs, v.key), "quitar");
  const sin = aplicarVariantePoke(inv, { fila: inv[0], v: vs[0], accion: "quitar", hoy });
  assert.equal(hermanasDe(sin, sin[0]).length, 2);                                                  // el ejemplar extra se fue
});
t("variante inicial: la de la fila abierta, si no la primera mía, si no la base", () => {
  const holo = base({ estado: "en_mano", tcgcsvKey: "2|Holofoil" }), rev = { ...base({ id: "b", cardId: "sv1-10~3", baseCardId: "sv1-10", estado: "en_mano", tcgcsvKey: "3|Reverse Holofoil" }) };
  assert.equal(claveInicial(vs, [holo, rev], rev, "1|Normal"), "3|Reverse Holofoil");               // abrí el ejemplar Reverse
  assert.equal(claveInicial(vs, [holo, rev], null, "1|Normal"), "2|Holofoil");                      // abrí la carta: la primera que tengo
  assert.equal(claveInicial(vs, [base()], base(), "1|Normal"), "1|Normal");                         // no tengo nada: la base
  assert.equal(claveInicial(vs, [base()], base(), null), "1|Normal");                               // sin base conocida: la primera
});
t("variante inicial: la carta de siempre sin variante asignada se ve tal cual (ninguna seleccionada)", () => {
  assert.equal(claveInicial(vs, [base({ estado: "sin_publicar" })], base({ estado: "sin_publicar" }), "1|Normal"), null);
  assert.equal(claveInicial([], [base()], base(), null), null);
});
t("filas de una carta de colección: su fila ligada y sus hermanas", () => {
  const f = base({ estado: "en_mano", tcgcsvKey: "2|Holofoil" });
  assert.equal(filasDeColeccion([f], f).length, 1);
  assert.deepEqual(filasDeColeccion([f], null), []);
});
console.log(`\n${n} pruebas en verde`);
