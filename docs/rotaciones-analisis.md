# Análisis de rotaciones: ¿cuándo se compra en la bajada? (23-dic-2026)

**Datos:** historial mensual de TCGplayer (`tcgcrypto-hist`, media mensual desde 2024-02), solo variantes con precio base ≥ US$3. **Base** = media de enero a marzo previos. **Mes 0** = abril, el mes de la rotación.
**Rotaciones:** abril 2024 (sale E: Battle Styles a Fusion Strike), abril 2025 (sale F: Brilliant Stars a Crown Zenith), abril 2026 (sale G: Scarlet & Violet base a Paldean Fates). La de 2024 tiene solo 2 a 3 meses de base, así que pesa menos.

## Hallazgo 1: el conjunto NO cae
Mediana de todas las variantes de los sets que rotaron, contra la base:

| Rotación | mes 0 | mes 3 | mes 6 | mes 9 |
|---|---|---|---|---|
| 2024 (n=326) | +1% | +6% | +5% | +19% |
| 2025 (n=461) | +9% | +7% | +35% | +32% |
| 2026 (n=479) | +19% | +42% | +37% | sin datos aún |

El mercado completo subió en los tres años. Una compra «porque bajó el set» no se sostiene en general.

## Hallazgo 2: los entrenadores sí caen
Se tomaron las variantes con nombre de entrenador (heurística por nombre; pocas, por el piso de US$3):

| Rotación | Entrenadores | Cayeron ≥15% en los meses 1 a 6 | Caída mediana al valle | Mes del valle (mediana) | Rebote desde el valle |
|---|---|---|---|---|---|
| 2024 | 15 | 66% | −32% | 5 | +13% |
| 2025 | 28 | 53% | −43% | 4 | +3% |
| 2026 | 39 | 51% | −31% | 6 (aún sin cerrar) | −5% a la fecha |

Pokémon ex, V, VMAX y VSTAR: cayeron ≥15% solo el 11%, 23% y 5% de ellos.

## Lectura
- La bajada post-rotación es **de las cartas jugadas de entrenador** (Ball, Orders, Research, estadios, herramientas), no de los Pokémon en general ni de las ilustraciones.
- El valle llega **entre los meses 4 y 6** (agosto a octubre), no en el mes 0.
- El rebote fue débil (+3% a +13%): sirve para completar colecciones a buen precio, menos para revender rápido.

## Límites
- Los entrenadores se detectaron por nombre y son pocos (15 a 39 por rotación); falta un criterio mejor, p. ej. usar las listas históricas de Limitless.
- La rotación de 2026 llega hasta ~mes 8 (diciembre); su valle puede no haber terminado.
- Medias mensuales: un valle de pocas semanas no se ve.
- No se analizó la rotación de 2023 (no hay datos antes de febrero de 2024).
