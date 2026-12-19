# Entrega de turno (issue #54, 19-dic-2026)

Registro diario de Espíritu rediseñado como una **entrega de turno a su yo del futuro**, pensado para el estado
degradado (días bajos): un gesto por respuesta, saltar siempre disponible, sin veredictos, sin rachas, sin deuda.
Origen: conversación del 18/19-dic-2026 (agotamiento recurrente; el registro fino se caía en los valles mientras la
estructura —planner, tareas fijas, carteras— sostenía las responsabilidades).

## Qué hay
- **Espíritu (3)**, sobre `.app-fit` (4.6): franja de estado + filas expandibles de a una: **🌙 entrega** y **✨ wrapped**.
- **Entrega (5 pantallas, ~40 s)** — `modules/espiritu/EntregaFlujo.jsx`:
  1. *Cómo estuvo el día*: ánimo, energía, concentración, carga (1-5, con anclas escritas) y sueño en horas (4-10).
     Tras el ánimo aparecen chips de emoción opcionales (los `humors` de siempre).
  2. *Comida y agua*: poco / bien / de más · poco / bien / harto. Describe, no califica.
  3. *Toma y consumo*: dos listas **configurables por el usuario** (multi-selección; el consumo con dos niveles, "1" o
     "más de 1"), hora de la toma opcional y el chip **algo raro** (efectos comunes + una línea de texto). Avanzar sin marcar
     = "nada de eso" (`respondidas`); **saltar** = sin dato.
  4. *Hoy hubo*: ejercicio (prellenado desde la marca 🏋️ o `ejercicioLog`), cartas, amigos, avancé lo mío, algo impulsivo
     (1 / más de 1, con tipo opcional) y citas (las agendadas en Salud para confirmar + "otra cita").
  5. *Bitácora*: texto libre, opcional, con "posible fragmento" (material para las memorias).
- **Dashboard de Semana**: línea 📌 siempre visible (primer *no olvidar* + cuántos más + *en curso*); abierto, las dos listas
  con alta, cierre con un toque (conserva la fecha de cierre; "resueltos" con ↺ reabrir). **Persisten hasta cerrarlos.**
- **Aviso de las 21:30**: pasada esa hora (ventana hasta las 04:00; de madrugada cuenta para el día que terminó), al abrir
  Angst o volver a ella aparece *Hacer ahora / Después / Hoy no*. "Después" vuelve a los 15 min; "Hoy no" se recuerda esa noche;
  con la entrega hecha no aparece. Complemento fuera de la app: alarma diaria 21:30 en el reloj del teléfono.
- **Wrapped**: las rachas (que se reinician) se reemplazan por *días con entrega este ciclo* y *días de gym* (sin reinicio);
  nueva tarjeta **para la consulta** (7/28 días, copiable): promedios, días con cada ítem de toma/consumo, "algo raro",
  impulsivos, amigos y cruce con/sin cada ítem de toma (energía, concentración, ánimo, sueño de esa noche).
- **Archivados** (ocultos, claves de datos intactas): Ingesta/Nutrición (6), Fadiman (5), Emprendimientos/Nutria (2).
  Sale "🍽️ Ingesta" del menú ➕ y `kcalHoy` del dashboard. Reactivar = devolver el id a `ORDER`.

## Datos (R8)
- Campos existentes de `dayData[dk]` **sin cambio**: `energy`, `concentration`, `sleep` (horas), `humors`, `intensity`, `summary`.
- Campos nuevos, opcionales, dentro del día: `animo` (1-5), `carga` (1-5) y `entrega{}`:
  `comida`, `agua`, `toma{id:true}`, `tomaHora`, `consumo{id:1|2}`, `raro[]`, `raroTexto`, `hoy{ejercicio,cartas,amigos,propio,impulsivo,impulsivoTipo[],citas[],citaOtra}`,
  `bitacora`, `fragmento`, `respondidas[]`, `hecha` (ISO).
- **Una clave nueva**: `entregaEstado` → `{ pendientes:{enCurso[],noOlvidar[]}, config:{toma[],consumo[],efectos[]}, gate:{<día>:"hoy-no"} }`.
  Cableada en `CORE_EXPORT_FIELDS` (`core/persistence.js`), `saveToStorage`, `buildExportPayload`, `restoreFromPayload`,
  carga inicial y `manifest.js`; `npm run audit:export` la cubre (26 campos × 3 lugares).
- **Privacidad**: el repo es **público**. Las listas de toma y consumo no están en el código (la prueba
  `tests/entrega-turno.mjs` falla si aparece un nombre de tratamiento o sustancia); el usuario las arma una vez dentro de la app
  y viajan solo por Angst-data (privado) con 📤/📥.
- Sueño: se conserva en **horas** (la serie histórica mezcla la escala antigua 1-5 —valores 2 a 5— con horas —6 a 10—; no se migró).

## Archivos
`modules/espiritu/entregaModel.js` (lógica pura) · `EntregaFlujo.jsx` · `EspritPage.jsx` (reestructurado) · `core/PendientesVivos.jsx` ·
`core/SemanaDashboard.jsx` (línea 📌, sin kcal) · `core/App.jsx` (estado, aviso, ORDER, CSS `.espiritu*`, `.dp-l3`) ·
`tests/entrega-turno.mjs` (`npm run test:entrega`).

## Pendiente de confirmar por el usuario (el sandbox no ve capturas)
- Que Espíritu colapsado quepa sin scroll (franja + 2 filas) en el dispositivo y que la entrega se vea bien en la tablet.
- Que el aviso aparezca al abrir la app pasadas las 21:30 y que "Después / Hoy no" se sientan bien.
- Armar sus listas de toma, consumo y efectos la primera vez.
- Ideas aparcadas: filtrar la bitácora por "posible fragmento"; cruce de más variables en el resumen para la consulta.
