// Historial mensual de colecciones en Yu-Gi-Oh!/Digimon. Correr: node tests/pokecripto-historial-colecciones-juegos.mjs
import assert from "node:assert/strict";
import { avancesDeJuego, claveHistorial } from "../modules/pokecripto/lib/historial-colecciones-juegos.mjs";
import { registrarSnapshotMes, serieColeccion, variacionMensual, TOTAL_COLECCIONES } from "../modules/pokecripto/lib/colecciones.mjs";
import { LOCAL_KEY_FIELDS } from "../core/persistence.js";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const carta = (k, mk) => ({ k, n: "c" + k, v: mk == null ? [] : [[k, "Normal", 0, "N-" + k, "Rare", mk, null, null]] });
const cartas = { z: [carta("1", 2), carta("2", 3), carta("3", null)] };
const cols = [{ id: "z", nombre: "Zombie" }];
const fila = (k, mk, q = 1) => ({ id: "f" + k, juego: "yugioh", cardId: k, carpeta: "Zombie", estado: "en_mano", tcgMarket: mk, cantidad: q });

t("el avance de una colección sale de sus filas y del catálogo (conseguidas, valores, cartas con precio)", () => {
  const av = avancesDeJuego(cols, id => cartas[id], [fila("1", 2, 2)]);
  assert.equal(av.Zombie.total, 3); assert.equal(av.Zombie.conseguidas, 1); assert.equal(av.Zombie.valorTotal, 5);
  assert.equal(av.Zombie.valorConseguido, 4); assert.equal(av.Zombie.conPrecio, 2);                // 2 copias × $2; una carta sin precio
  assert.equal(av[TOTAL_COLECCIONES].total, 3);
});
t("un snapshot por mes; el mes en curso se actualiza y la variación compara contra el mes anterior", () => {
  let h = registrarSnapshotMes([], "2026-11-20", avancesDeJuego(cols, id => cartas[id], [fila("1", 2)]));
  h = registrarSnapshotMes(h, "2026-12-08", avancesDeJuego(cols, id => cartas[id], [fila("1", 2), fila("2", 3)]));
  h = registrarSnapshotMes(h, "2026-12-09", avancesDeJuego(cols, id => cartas[id], [fila("1", 2), fila("2", 3)]));   // mismo valor: nada cambia
  assert.equal(serieColeccion(h, "Zombie").length, 2);
  const vm = variacionMensual(h, "Zombie", "2026-12");
  assert.equal(vm.desde, "2026-11"); assert.equal(vm.deltaConseguido, 3);
});
t("sin precios no se registra un valor 0 falso", () => {
  assert.deepEqual(registrarSnapshotMes([], "2026-12-08", avancesDeJuego(cols, () => [carta("9", null)], [])), []);
});
t("la clave viaja en el export (LOCAL_KEY_FIELDS) para los dos juegos", () => {
  assert.equal(LOCAL_KEY_FIELDS.yugiohColeccionesHistorial, claveHistorial("yugioh"));
  assert.equal(LOCAL_KEY_FIELDS.digimonColeccionesHistorial, claveHistorial("digimon"));
});
console.log(`\n${n} pruebas en verde`);
