# Entrega de turno (issues #54, #56 y #59, 19/25-dic-2026)

Registro diario de Espíritu rediseñado como una **entrega de turno a su yo del futuro**, pensado para el estado
degradado (días bajos): un gesto por respuesta, saltar siempre disponible, sin veredictos, sin rachas, sin deuda.
Origen: conversación del 18–20-dic-2026 (agotamiento recurrente; el registro fino se caía en los valles mientras la
estructura —planner, tareas fijas, carteras— sostenía las responsabilidades).

## Principio rector: UNA SOLA FUENTE DE DATOS
La entrega no es un silo nuevo: es **una pasada nocturna que lee y escribe en las fuentes que ya existen**. Solo guarda por
su cuenta lo que no tiene casa en ninguna otra parte. (La v1 del #54 duplicaba varias cosas; el #56 lo corrigió y migró.)

| Paso de la entrega | Fuente única |
|---|---|
| Energía, concentración, sueño (h), emociones | `dayData[dk]` (`energy`, `concentration`, `sleep`, `humors`) |
| Carga del día | `dayData[dk].workLevel` (relajado / normal / duro / libre — el nivel de trabajo de siempre) |
| Ánimo 1-5 | `dayData[dk].animo` (único campo numérico nuevo) |
| **Cómo se resolvió la comida · qué comiste · aseo** (pantalla 2) | **Planner (Cocina & Aseo)**: `dayData[dk].cookingMode`, `menu`, `aseoMode`, con las opciones compartidas `cookingOpts`/`aseoOpts` (agregar una desde la entrega la agrega al planner) |
| Comida (poco/bien/de más) · agua · consumo · efectos · avancé lo mío · algo impulsivo · "posible fragmento" | `dayData[dk].entrega{}` (sin casa previa) |
| Toma de medicamentos (+ franja mañana/mediodía/tarde/**noche**) | **Salud**: la lista es la de los eventos `medicamento` de la persona (sin lista paralela); el día se marca en `ev.tomas[dk]` (`true` o franja) |
| Salud familiar (tú + hijos) | **Salud**: los chips salen de `kidsHealth.family`; tocar uno abre el registro de síntomas existente (`SaludRegistro`) con la fecha del día |
| "Me lo reportó" | **Salud**: campos opcionales `reportadoPor` / `reportadoNombre` del evento `sintoma`; se ven en la línea de tiempo y la búsqueda global los encuentra (`eventMatches`, `eventLine`) |
| Hoy hubo: vi amigos, ejercicio, romántico, compras, melee, pokémon | `calMarks[dk]` (las marcas del calendario; `conMarcaAlternada`) |
| Citas del día | **Salud** (solo lectura) |
| Gasto · cartas | se abren sus formularios del ➕ (Presupuesto / Pokécripto); no se copian |
| Bitácora | `dayData[dk].summary` (el resumen del día); muestra las notas rápidas (`randomNote`) como material |
| En curso · no olvidar | `entregaEstado.pendientes` (sin casa previa; persisten hasta cerrarse) |

## Qué hay
- **Espíritu (3)** sobre `.app-fit` (4.6): franja de estado + filas expandibles de a una: **🌙 entrega** y **✨ wrapped**.
- **Entrega, 6 pantallas** (`modules/espiritu/EntregaFlujo.jsx`): cuerpo · comida, agua y aseo · toma y consumo (con bloque **Efectos**
  propio) · salud · hoy hubo · bitácora. Avanzar sin marcar = "nada de eso" (`respondidas`); **saltar** = sin dato.
- **Dashboard de Semana**: línea 📌 siempre visible; abierto, "no olvidar" y "en curso" con alta, cierre con un toque (conserva
  la fecha) y "resueltos" con ↺ reabrir.
- **Aviso 21:30**: ventana hasta las 04:00 (de madrugada cuenta para el día que terminó). Al abrir Angst o volver a ella:
  *Hacer ahora / Después / Hoy no*. "Después" vuelve a los 15 min; "Hoy no" se recuerda esa noche. Alarma diaria en el teléfono.
- **Wrapped**: rachas reemplazadas por *días con entrega* y *días de gym* (sin reinicio); tarjeta **para la consulta** (7/28 días,
  copiable) con promedios, toma por medicamento y por franja, consumo, efectos, síntomas registrados, impulsivos, amigos,
  ejercicio y cruce con/sin cada medicamento (energía, concentración, ánimo, sueño de esa noche).
- **Archivados** (ocultos, claves intactas): Nutrición (6), Fadiman (5), Emprendimientos (2).

## Avisos y alertas (issue #59)
- **Aviso de uso seguido**: 60 minutos **corridos** con Angst visible (cuenta aunque solo se estén viendo videos; no mira toques).
  Un hueco de 10 min o más (pantalla apagada, otra app, tablet dormida) cuenta como descanso y reinicia la cuenta. Popup con
  *Hacer la entrega ahora* (solo de noche y con la entrega pendiente) / *10 min más* / *Ya cierro* / *Hoy no avisar*
  (`entregaEstado.sesionSilencio`). Si sigues, repite cada 30 min; vibración corta si el dispositivo la tiene. No interrumpe la
  entrega abierta ni el aviso de las 21:30. Lógica pura en `avanzarSesion` (probada con relojes simulados).
  Limitación: con la pestaña cerrada o en segundo plano la web no puede avisar; para eso sirve un temporizador del reloj del teléfono.
- **Alertas de aseo en el dashboard** (líneas ámbar sobre la 📌, solo cuando se cumplen; en el panel abierto, botón *tarea de hoy*
  que agrega una tarea mínima con `agregarTareaRapida`):
  · **7 días seguidos en "vivir en la mugre"; un día SIN registro cuenta como mugre.** Se cuenta hacia atrás desde hoy; hoy cuenta si
    está marcado, o si ya pasaron las 21:30 sin registro (antes de esa hora no cuenta ni corta); no mira antes del primer día con datos;
    otro estado de aseo corta la cuenta; tope de visualización "+30".
  · **30 días sin "aseo profundo"** (días desde el último registrado; si nunca hubo y hay 30+ días de datos, "sin aseo profundo registrado").
- **Ajustes** (en el panel abierto del dashboard; 0 apaga): `config.sesionMin` (60), `config.alertaAseo.{mugreDias (7), profundoDias (30),
  mugreOpt, profundoOpt}`. Todo dentro de `entregaEstado.config`: sin claves nuevas ni migración.

## Datos (R8)
- Clave nueva única: `entregaEstado` → `{ pendientes, config:{consumo[],efectos[]}, gate:{<día>:"hoy-no"}, yoId?, migradoV1? }`.
  Cableada en `CORE_EXPORT_FIELDS`, `saveToStorage`, `buildExportPayload`, `restoreFromPayload`, carga inicial y `manifest.js`;
  `npm run audit:export` la cubre.
- Campos opcionales nuevos en `kidsHealth.events`: `tomas` (medicamento), `reportadoPor`/`reportadoNombre` (síntoma). Sin migración
  de lo antiguo: los eventos sin esos campos siguen igual.
- **Migración explícita `migrarEntregaV1`** (idempotente, no destructiva; al abrir y al restaurar un respaldo): mueve lo que la v1
  guardó por su cuenta (`entrega.hoy.amigos/ejercicio` → marcas, `bitacora` → `summary`, `carga` → `workLevel`, lista y
  tomas de la entrega → medicamentos de Salud) y deja el original en `entrega.v1`. Reutiliza el medicamento si ya existía por título.
- **"Yo" en Salud**: por defecto el primero de la familia; se puede fijar con `entregaEstado.yoId`.
- **Privacidad**: el repo es **público**. Tratamiento y consumo no están en el código (la prueba falla si aparecen); el consumo
  lo arma el usuario dentro de la app y viaja solo por Angst-data (privado). El tratamiento vive en Salud.
- Sueño: sigue en **horas** (la serie histórica mezcla escala 1-5 antigua con horas; no se migró).

## Archivos
`modules/espiritu/entregaModel.js` (lógica pura) · `EntregaFlujo.jsx` · `EspritPage.jsx` · `core/PendientesVivos.jsx` ·
`core/SemanaDashboard.jsx` · `core/App.jsx` (estado, aviso, migración, `marcarDia`, ORDER, CSS) · `modules/salud/saludModel.js`
(`medicamentosActivos`, `marcarToma`, `tomaDeDia`, `reportadoPor`) · `saludActions.js` · `SaludPage.jsx` ("me lo reportó") ·
`tests/entrega-turno.mjs` (`npm run test:entrega`).

## Pendiente de confirmar por el usuario (el sandbox no ve capturas)
- Espíritu colapsado sin scroll y la entrega en la tablet.
- Que el aviso aparezca al abrir la app pasadas las 21:30.
- Armar la lista de consumo la primera vez; revisar que el medicamento aparezca en Salud (se crea desde "+ medicamento").
- `test:pokecripto-fuente` ya fallaba antes de estos cambios (ajeno a esta obra).
- Ideas aparcadas: filtrar la bitácora por "posible fragmento"; fecha de lo visto/jugado en Cine/Juegos (hoy sin fecha).
