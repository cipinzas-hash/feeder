# Módulo tcgcrypto (issue #42)

Pokécripto para otros TCGs. Selector de juego arriba; las colecciones de cada juego como filas que se expanden en línea.
Por ahora **Yu-Gi-Oh!** y **Digimon**. **Pokémon sigue en su módulo (Pokécripto)**; el merge es un paso posterior, cuando
tcgcrypto esté probado.

## Colecciones
- **Yu-Gi-Oh!** — Dark (monstruos de atributo DARK), Zombie (tipo Zombie + cartas que mencionan Zombie en su texto) y Eldlich
  (arquetipo Eldlich y su soporte, por arquetipo, nombre o texto). Una carta = un nombre; sus impresiones son "versiones" y se
  elige la que gusta.
- **Digimon** — Numemon: solo cartas de Numemon, todas sus artes. Cada producto de TCGplayer es una carta distinta.
- **Yu-Gi-Oh! · Hobby League** 🎟️ (10-dic-2026) — colección **por impresión**, no por atributos de la carta: los 7 sets «Hobby League 1» a «Hobby League 7»
  de TCGplayer (2004-2008, 43 cartas hoy). La definición lleva `sets` (índices de esos sets en el archivo, los arma el bot); `cartasDeColeccion`
  (`modules/tcgcrypto/logica.js`) devuelve cada carta solo con las versiones de esos sets y la marca `soloImpresiones`, y `resumenFilas` solo cuenta las
  variantes de esa impresión (la misma carta de otro set no la completa). El archivo conserva todas las versiones de la carta (se comparten con el pool y
  las demás colecciones). Prueba: `npm run test:hobbyleague` y la sección Hobby League de `tests/tcgcrypto-pool.mjs`.
- Cada colección es **individual** (misma regla que Pokécripto, issue #39): la misma carta en dos colecciones son dos marcas.

## Qué muestra
Marco verde = conseguida, rojo = por conseguir. Cada colección: completitud (barra por tramos: rojo/naranjo/amarillo/verde,
dorada con "¡completada!" al 100 %), valor conseguido / valor total. Ficha de carta: versiones agrupadas por set con precio
de mercado, bajo y alto; elegir versión, marcar conseguida, cantidad, costo y notas.
El valor de una carta es el de la versión elegida; sin elegir, el de la versión más barata con precio.

## Vistas, filtros y pantalla completa
- Cada colección tiene dos vistas (se recuerda la elegida): **Por edición** (grupos por set, la edición más reciente primero, con su
  avance x/y y barra; cada edición se abre o cierra) y **A–Z**. En la vista por edición una carta aparece en **cada** edición donde
  tiene alguna impresión (con el número y las rarezas de ESA edición y su precio; ★ marca la versión elegida). La propiedad es por
  carta, no por impresión: si la tienes, cuenta en todas las ediciones donde aparece. El orden sale de `setFechas` (fecha de
  publicación del set en tcgcsv, que en reimpresiones de fecha puede ser reciente; sin fecha, por `setIds`).
- Búsqueda de texto (nombre, arquetipo, número, set, rareza), modo Todas/Faltan/Tengo y **Filtros** de biblioteca: el bot declara
  `filtros` por juego (Yu-Gi-Oh!: tipo de carta, categoría, atributo, tipo/subtipo, nivel/rango; Digimon: tipo, color, nivel, forma)
  y los datos por carta en `m`. O dentro de un campo, Y entre campos. Con pocos resultados (≤ 80) las ediciones se abren solas.
- Pantalla completa (como Pokécripto): tocar la miniatura de una carta o la imagen de la ficha, o la 🔍 de una versión. × arriba a la
  derecha, datos bajo la carta y flechas para recorrer la lista (las cartas mostradas, o las versiones de esa carta).
- Yu-Gi-Oh!: se excluyen fichas (tokens) y cartas fuera de juego.

## Datos
- Bot: `modules/feed/scripts/build-tcgcrypto.mjs` + `.github/workflows/update-tcgcrypto.yml` (diario 21:30 UTC, y a mano).
  Sin secrets. Escribe `modules/feed/data/tcgcrypto-yugioh.json`, `tcgcrypto-digimon.json` y `tcgcrypto-diag.json`
  (diagnóstico de la última corrida: cuántas cartas por colección, cuántas quedaron sin clasificar, etc.).
- Precios y catálogo: **tcgcsv.com** (espejo diario de TCGplayer, sin key ni cuota). Clasificación de Yu-Gi-Oh!: **YGOPRODeck**
  (una llamada con toda la base; sus imágenes NO se hotlinkean: se usan las de cada producto de TCGplayer).
- Precios en **USD de TCGplayer** (no es precio local).
- Formato compacto: `carta = {k, n, c:[colecciones], v:[[productId, subtipo, idxSet, número, rareza, mercado, bajo, alto]]}`.
- Estado propio (`angst-tcgcrypto-estado-v1`, clave nueva en `LOCAL_KEY_FIELDS`): viaja en el export 💾 / Angst-data.

## Agregar una colección o un juego
Colecciones: criterio en `COLECCIONES_YGO` / `coleccionesYgo()` (Yu-Gi-Oh!) o en el filtro de `construirDigimon()`.
Colección por impresión (sets concretos): ver Hobby League en `COLECCIONES_YGO` y `esSetHobbyLeague()`; basta declarar `sets` en la definición del archivo.
Juego nuevo: función `construir<Juego>()` en el bot (categoría de tcgcsv), una entrada en `TCGS` de `TcgCryptoPage.jsx`.

## Pendiente respecto de Pokécripto (no replicado todavía)
Snapshots mensuales del valor por colección, hoja imprimible de placeholders, Price Watch, carpeta por ilustrador,
registro de reverse. Tampoco hay aún filtro por rango de ATK/DEF ni búsqueda dentro del texto de efecto. Se evalúan al hacer el merge.
