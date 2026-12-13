// Foto exacta por variante de Pokémon (lib/imagen-variante.mjs). Correr: node tests/pokecripto-imagen-variante.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { urlsFotoProducto, comparteFoto, urlsMiniDeFila, fotoHdDeFila, PLANTILLA_IMAGEN_POKEMON } from "../modules/pokecripto/lib/imagen-variante.mjs";
import { variantesDeShard } from "../modules/pokecripto/lib/variantes-pokemon.mjs";

let n = 0;
const t = (nombre, fn) => { fn(); n++; console.log("✓", nombre); };
const CDN = "https://tcgplayer-cdn.tcgplayer.com/product/";

t("orden de las URLs: mini (200w), ficha (400w) y hd (1000x1000 primero); la foto de set+número queda al final como respaldo", () => {
  const resp = ["https://images.pokemontcg.io/me1/127.png"];
  assert.deepEqual(urlsFotoProducto(654466, { orden: "mini", respaldo: resp }), [`${CDN}654466_200w.jpg`, `${CDN}654466_400w.jpg`, "https://product-images.tcgplayer.com/fit-in/1000x1000/654466.jpg", resp[0]]);
  assert.equal(urlsFotoProducto(654466)[0], `${CDN}654466_400w.jpg`);                       // ficha por omisión
  assert.equal(urlsFotoProducto(654466, { orden: "hd" })[0], "https://product-images.tcgplayer.com/fit-in/1000x1000/654466.jpg");
  assert.ok(PLANTILLA_IMAGEN_POKEMON.includes("{id}"));
});
t("sin producto (carta sin variante) devuelve solo la foto de siempre, sin duplicados ni vacíos", () => {
  assert.deepEqual(urlsFotoProducto(null, { respaldo: ["a", "a", null, "b"] }), ["a", "b"]);
  assert.deepEqual(urlsFotoProducto(undefined), []);
});
t("filas de inventario: la que es variante usa la foto de SU producto; la que no, la de siempre", () => {
  const conVar = { image: "viejaS", imageHd: "viejaH", tcgcsvPid: 671327 };
  assert.equal(urlsMiniDeFila(conVar)[0], `${CDN}671327_200w.jpg`); assert.equal(urlsMiniDeFila(conVar).at(-1), "viejaS");
  assert.equal(fotoHdDeFila(conVar), "https://product-images.tcgplayer.com/fit-in/1000x1000/671327.jpg");
  const plana = { image: "viejaS", imageHd: "viejaH" };
  assert.deepEqual(urlsMiniDeFila(plana), ["viejaS"]); assert.equal(fotoHdDeFila(plana), "viejaH");
  assert.equal(fotoHdDeFila({ image: "x" }), "x"); assert.equal(fotoHdDeFila(null), null); assert.deepEqual(urlsMiniDeFila(null), []);
});

// Carta real: Risky Ruins (ME01 127): Normal y Reverse = pid 654466 (misma foto); el Prize Pack es otro producto (671327) → otra foto
const dir = new URL("../modules/feed/data/pokemon-variantes/", import.meta.url);
const indice = JSON.parse(readFileSync(new URL("index.json", dir), "utf-8"));
const g = indice.grupos.find(x => x.nombre === "ME01: Mega Evolution");
const vs = g ? variantesDeShard(JSON.parse(readFileSync(new URL(`${g.id}.json`, dir), "utf-8")), indice, "127", "Risky Ruins") : [];
const normal = vs.find(v => v.sub === "Normal" && !v.grupoSello), rev = vs.find(v => v.sub === "Reverse Holofoil" && !v.grupoSello), pp = vs.find(v => v.grupoSello);
if (normal && rev && pp) {
  t("Risky Ruins: Normal y Reverse comparten foto (lo avisa la ficha); el sello/Prize Pack tiene la suya, distinta", () => {
    assert.ok(comparteFoto(vs, normal) && comparteFoto(vs, rev));
    assert.ok(!comparteFoto(vs, pp));
    assert.equal(urlsFotoProducto(normal.pid)[0], urlsFotoProducto(rev.pid)[0]);
    assert.notEqual(urlsFotoProducto(pp.pid)[0], urlsFotoProducto(normal.pid)[0]);
    assert.ok(!comparteFoto(vs, null) && !comparteFoto(null, normal) && !comparteFoto([], normal));
  });
} else console.log("· (Risky Ruins no está en el catálogo de variantes: prueba real omitida)");
console.log(`\n${n} pruebas OK`);
