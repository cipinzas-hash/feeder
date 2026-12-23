# Staples y meta (Price Watch, 22-dic-2026)

- **Fuente:** Limitless TCG. Su `robots.txt` lo permite todo. `/decks` lista los arquetipos con su cuota; la página de cada arquetipo (`/decks/<id>`) trae sus **cartas core** con set, número y el % de listas que las incluyen (en el atributo `data-tooltip`: «99.79% of decklist include 4 of this card»).
- **Uso de una carta** = Σ (cuota del arquetipo × % de listas que la incluyen) = probabilidad de que un mazo del meta la juegue. Se leen los arquetipos que cubren el 92% del meta (máx. 30). Se guardan las de uso ≥ 2% (`STAPLES_UMBRAL`).
- **Versiones especiales (23-dic-2026):** la carta se identifica por su nombre y se muestran **todas sus impresiones de rareza alta** (Ultra Rare, Illustration Rare, Special Illustration Rare, Hyper Rare, Secret Rare, Shiny, Rainbow, Alternate Art, Amazing Rare, Radiant, ACE SPEC) en cualquier set. Se omiten Common, Uncommon, Rare, Holo Rare y Double Rare. La rareza y el acabado son campos distintos en TCGplayer («Illustration Rare» es rareza; «Holofoil», acabado).
- **Emparejado:** código de set de Limitless → nombre del set (`/cards`) → grupo de TCGplayer (tcgcsv, por nombre) → productos con ese número → una entrada por variante, con su precio.
- **Alcance:** solo las cartas «core» (las que casi todo mazo del arquetipo juega); las flex no aparecen. Las energías básicas (set MEE) no se emparejan.
- **Bot:** `build-staples.mjs`, workflow `update-staples.yml` (lunes 07:30 UTC). Salida: `data/staples.json` y `staples-registro.txt`. Si Limitless cambia su formato, falla con aviso (issue) y no sobrescribe.
- El precio en pesos de los staples lo agrega `build-tcgmatch-oficial.mjs` (los staples entran a su universo).
