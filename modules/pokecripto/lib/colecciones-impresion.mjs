// Colecciones de Yu-Gi-Oh! POR IMPRESIÓN (issue #53): qué sets (nombre en TCGplayer) cuentan para cada una. Sin red ni React: se prueba en node.
// Qué set pertenece a cada colección por impresión (nombre del set en TCGplayer). Corte: hasta el formato Edison (abril de 2010), con Battle Pack como excepción.
export const POR_IMPRESION = {
  hobbyleague: n => /^Hobby League \d+$/i.test(n),
  championpack: n => /^Champion Pack \d+$/i.test(n),
  tournamentpack: n => /^Tournament Pack \d+$/i.test(n),                       // no OTS Tournament Pack, Speed Duel: Tournament Pack ni Ultimate Tournament Pack
  turbopack: n => /^Turbo Pack:? Booster (One|Two)\b/i.test(n),                 // «Turbo Pack Booster One Pack» y «Turbo Pack: Booster Two»
  battlepack: n => /^Battle Pack(:| 2:| 3:) /i.test(n),                         // no «Battle Pack Tournament Prize Cards»
};
