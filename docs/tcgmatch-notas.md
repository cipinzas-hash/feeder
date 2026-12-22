# TCGmatch: lo que sabemos (22-dic-2026)

Notas para no volver a descubrirlo. Fuente de los hechos: pruebas hechas desde GitHub Actions con la identificación `angst-feeder-bot`.

- **Qué es:** marketplace chileno (tcgmatch.cl). Su catálogo calza con el de TCGplayer, incluidos los nombres con el acabado entre paréntesis.
- **Permisos:** su `robots.txt` permite las páginas de cartas y productos y prohíbe `/api/`. Las búsquedas por nombre se cargan por esa API, así que **no se usan**.
- **Página de set** (`/cartas/pokemon/<slug>`): trae embebidos (`__NEXT_DATA__`) solo las **24 cartas sueltas más vendidas** y 6 sellados, más el total del set. No pagina por URL.
- **Página de producto** (`/producto/catalogo/<id>`): trae todo en `pageProps.catalog`: `markets.tcgplayer` (id de TCGplayer, precios en USD, `printing` y `printings`) y `markets.tcgmatch` (precios en CLP: low, mid, high, market; `countSellers`; ventas).
- **Ids consecutivos por set:** las cartas de un set tienen ids contiguos (p. ej. McDonald's 2019: 38941–38952). El bot parte de un ancla del set y camina hacia ambos lados hasta salir del set (`catalog.set.slug`).
- **Calce exacto:** la página de producto incluye el id de TCGplayer (`markets.tcgplayer.id`), así que se une por pid, sin adivinar por nombre.
- **Variantes (ojo):** TCGplayer separa los precios por acabado (Normal, Reverse Holofoil…) dentro del mismo producto, pero **TCGmatch guarda un solo precio en pesos: el de la versión principal** (`tcgplayer.printing`). Para otras versiones el precio local es una estimación (pesos de la principal × razón de dólares) o «sin dato».
- **Precio de cartas con pocos vendedores:** el market puede ser viejo; por eso se guarda `countSellers`.
- **Sitemap:** `/sitemap-sets.xml` lista los sets de Pokémon (222). `/sitemap-products.xml` son avisos de vendedores, no el catálogo.

## Bot
- `build-tcgmatch-oficial.mjs` (workflow `update-tcgmatch-oficial.yml`): todo el Price Watch nuevo (distribución oficial). Escribe `data/tcgmatch/oficial.json` y `oficial-ids.json`; lee hasta 1.000 páginas por corrida (dos al día), recuerda el progreso por set y después refresca lo más viejo. Para un set que se llama distinto allá, se agrega un alias en `ALIAS_SLUG` del script.
- El bot antiguo de Price Watch (`build-tcgmatch-watch.mjs`, filas del inventario) se retiró el 22-dic-2026 cuando se terminó el Price Watch viejo.
