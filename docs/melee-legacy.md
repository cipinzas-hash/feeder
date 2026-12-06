# Melee: puesta al día (Legacy) y Reciente

Issue #46. Pedido de Cristopher (28-nov-2026): ponerse al día con los majors y super majors posteriores a Genesis 7 (feb-2020 en adelante), un torneo por semana,
del más antiguo al más reciente, con criterio amplio ("que no me falte melee").

## Dónde viven los datos (todo en `modules/feed/data/`, repo `feeder`)
| Archivo | Qué es | Quién lo escribe |
|---|---|---|
| `melee.json` / `melee-state.json` | Reciente: lo que el módulo sigue en vivo (lista de meleemajors.gg desde jun-2026) | `update-melee.yml` (cada hora) |
| `melee-legacy-queue.json` | Cola de la puesta al día, ordenada de más antiguo a más reciente | a mano / sonda (no la toca ningún bot) |
| `melee-legacy-state.json` | Qué se liberó y cuándo, intentos, omitidos, clips ya resueltos | `update-melee-legacy.yml` |
| `melee-legacy.json` | Ítems de archivo liberados (mismo formato que `melee.json`, con `legacy: true` y `liberadoAt`) | `update-melee-legacy.yml` |

No hay claves nuevas en `localStorage`: el interruptor Reciente/Legacy arranca siempre en Reciente. Los "vistos" siguen en `angst-feed-melee-vod-vistos-v1`.

## Flujo
- `update-melee-legacy.yml` corre a diario 13:30 UTC (o a mano con `forzar` / `reprocesar`). Libera cada 7 días; el resto de los días solo completa clips pendientes (cada 20 h, durante 30 días desde que quedó pendiente; al vencer el torneo queda CERRADO en `estado.cerrados` con el motivo de cada set que falta) o no hace nada. `build-melee-legacy.mjs` decide con `elegirSiguiente` (margen de 1 día para no perder una
  semana por una liberación manual), toma el primero de la cola, y lo procesa con `fetchMeleeItems` (el mismo constructor de archivo que Reciente) con `{ torneos, permitirSinCanal, busquedaAbierta }`.
- Un torneo que no produce archivo 3 veces se omite y queda en `omitidos`. Ritmo: `LEGACY_CADA_DIAS` (7 por defecto).
- Cliente: `shared/catalog.js` trae `melee-legacy.json` como complemento (si falta no hay aviso de error) y marca `legacy: true`; `vitrina/melee.jsx` separa con el interruptor
  (`Interruptor` en `shared/ui.jsx`, el mismo de Presupuesto).

## Criterio de la cola (v2, 98 torneos, feb-2020 a may-2026)
Melee singles con >=150 entrants y >=4 de los 8 finalistas entre los jugadores recurrentes del top 8 del período (>=10 top 8; la "élite de la época" sale de los propios datos de
start.gg porque el repo solo tiene SSBMRank 2025). Sin series semanales online (East Coast Fridays, Coinbox/Cashbox, Xanadu...). Del 29-may-2026 en adelante: Reciente.
Fuente: `docs/sonda-melee-historico.json`. Se sumaron a mano los invitationals de pocos entrants que el corte por entrants deja afuera (Smash Summit 9, 10, 11, 13 y 14; Ludwig Championship Series 2, 3 y 5; Ludwig Smash Invitational), buscados por nombre exacto en start.gg. No aparecieron Smash Summit 12, 15 ni 16 (revisar nombres en start.gg).

## Videos
Canales de producción mapeados (CEO, Supernova, Riptide, GOML, Genesis, Port Priority, Battle of BC): búsqueda dentro del canal. Resto: búsqueda abierta en YouTube con guardas
(ambos jugadores en el título, el título nombra el torneo, ventana de publicación). Se pierde recall con títulos de siglas ("BH10"). Los clips sin video se reintentan (cada 20 h, 200 días).

## Sets de Dr. Mario sin VOD (hallazgos, 29-nov-2026)
Los sets de rondas tempranas casi nunca se suben set por set (búsquedas con 0 resultados en Port Priority, CEO y Riptide). start.gg trae `stream` en solo el 4-10 % de los sets y en ninguno de los
10 de Dr. Mario; el VOD de YouTube trae solo el stream principal. Probado con Gemini mirando el VOD en el segundo candidato: rechazó los 4 candidatos (`docs/sonda-doc-verificar.json`).
Decisión: no enlazar por marca de tiempo; los clips de Top 8 / Upsets donde se juega Dr. Mario llevan la etiqueta DOC.

## Push seguro de los workflows
`.github/scripts/reaplicar-sobre-origin.sh` reemplaza a `git reset --soft origin/main` en los reintentos de push: ese comando commitea el árbol viejo del checkout y revierte lo que otros
commits cambiaron mientras corría el job (así se borraron archivos de otra sonda el 29-nov-2026).

## Cuota de YouTube (10.000 unidades por día, compartidas por todos los bots)
Cada búsqueda (`search.list`) cuesta 100 unidades, pida 5 o 25 resultados. Una liberación puede necesitar ~60 búsquedas (6.000 u), así que el runner tiene un tope por corrida
(`LEGACY_MAX_BUSQUEDAS`, 30 = 3.000 u: Top 8 y upsets más grandes primero) y deja de buscar al primer error de cuota. Lo que falte queda en `pendientesClips` y se completa solo.
**Cuidado al probar:** reprocesar un torneo (`reprocesar`) gasta ~30 búsquedas cada vez; el 1-dic-2026 se agotó la cuota diaria con 5 reprocesos seguidos. La cuota se renueva a las 00:00 hora del Pacífico.
Por qué el primer torneo salió sin Top 8 (no fue la cuota): la fase de respaldo era "la última de la lista" y tomó un bracket de consuelo; ahora `faseDelTop8` evita brackets secundarios.

## Emparejamiento por listado del canal (dic-2026)

`search.list` (100 unidades, 25 resultados por relevancia) dejaba fuera sets de jugadores con muchos videos: Saving Mr. Lombardi 2 quedó con 2 de 14 clips del Top 8. Ahora la puesta al día
(`setListadoCanal(true)` en `build-melee-legacy.mjs`) hace así:

1. **Canal:** el mapeado en `PRODUCTION_CHANNELS`, o, en búsqueda abierta, el que subió los videos ya encontrados del torneo (`videos.list`, mayoría de votos).
2. **Listado:** `playlistItems` de la lista de subidas del canal, de la más nueva hacia atrás hasta pasar el inicio de la ventana (1 unidad por 50 videos, máx. 120 páginas).
   `completo=false` significa que se cortó por el tope: el resultado no es concluyente y se usa la búsqueda clásica como respaldo.
3. **Emparejamiento local** (`lib/melee-canal.mjs`): ambos jugadores en el título (sin sponsor, con alias, ignorando el personaje entre paréntesis), el título nombra el torneo,
   ventana de publicación (mín. 365 días), y la **ronda** del título no contradice la del set (WF vs GF entre los mismos rivales). Un listado completo sin match = el video no está en el canal.
4. **Reintentos:** a diario durante 30 días (`LEGACY_REINTENTO_DIAS`), sin tope de intentos. Cada corrida deja en el log y en el resumen de GitHub Actions `Top 8 N/M` y, por cada set que falta, su motivo.
   `melee-legacy.json > depuracion.listadoCanalDebug` dice qué canal se resolvió, cuántas subidas se vieron y si los videos ya conocidos aparecen en el listado (verificación de que el canal es el correcto).

Reciente (`melee.json`) no usa el listado todavía.

