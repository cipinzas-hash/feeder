// Pruebas de lib/imprimir.mjs (hoja de placeholders de los tres juegos). Correr: node tests/pokecripto-imprimir.mjs
import assert from "node:assert/strict";
import { htmlPlaceholders, escHtml, POR_HOJA } from "../modules/pokecripto/lib/imprimir.mjs";
let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const cartas = k => Array.from({ length: k }, (_, i) => ({ image: `https://x/${i}.jpg`, col: "Zombie", set: "Set <1>", num: `#${i}` }));

t("6 cartas por hoja: 13 cartas → 3 hojas", () => {
  assert.equal(POR_HOJA, 6);
  const h = htmlPlaceholders({ titulo: "Zombie", cartas: cartas(13) });
  assert.equal((h.match(/class="page"/g) || []).length, 3);
  assert.equal((h.match(/class="card"/g) || []).length, 13);
  assert.equal((h.match(/>PROXY</g) || []).length, 13);          // una marca PROXY por carta
});
t("el texto se escapa (nombres de set con < > & ' \")", () => {
  const h = htmlPlaceholders({ titulo: 'A&B "x"', cartas: cartas(1) });
  assert.ok(h.includes("Set &lt;1&gt;")); assert.ok(h.includes("A&amp;B &quot;x&quot;")); assert.ok(!h.includes("Set <1>"));
  assert.equal(escHtml(null), "");
});
t("medidas por juego: Yu-Gi-Oh! 59×86 y Pokémon/Digimon 63×88", () => {
  assert.ok(htmlPlaceholders({ cartas: cartas(1), ancho: 59, alto: 86 }).includes("repeat(3,59mm)"));
  assert.ok(htmlPlaceholders({ cartas: cartas(1) }).includes("repeat(2,88mm)"));
});
t("sin cartas: hoja vacía sin error y sin imagen", () => {
  const h = htmlPlaceholders({ cartas: [] }); assert.equal((h.match(/class="card"/g) || []).length, 0);
  assert.ok(!htmlPlaceholders({ cartas: [{ col: "a", set: "b", num: "c" }] }).includes("<img"));
});
console.log(`\n${n} pruebas en verde`);
