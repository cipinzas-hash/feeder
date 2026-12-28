// Ediciones no principales (por nombre de grupo de TCGplayer). Quedan fuera los World Championship Decks.
const RX = /promo|mcdonald|league|miscellaneous|deck exclusive|prize pack|trick or trade|jumbo|trainer kit|blister|professor|pop series|countdown|battle academy|first partner|rumble|pikachu world|burger king|best of|trading card game classic|starter set|my first battle/i;
export const esMiscelanea = n => RX.test(n || "") && !/world championship/i.test(n || "");

// Ediciones NUEVAS (últimos 90 días) cuyo nombre no calza con la lista de arriba pero que tampoco son una expansión principal («SV09: …», «ME: …»): se incluyen solas para no perder lanzamientos fuera de lo tradicional.
const PRINCIPAL = /^(SV|ME)\d{0,2}\s*[:\-]/i, NO_SON_DISTRIBUCION = /trainer gallery|galarian gallery|energies|energy|world championship/i;
export const esDistribucionNueva = (nombre, publicado, ahora = Date.now()) => {
  const t = Date.parse(String(publicado || "").slice(0, 10));
  return Number.isFinite(t) && ahora - t < 90 * 864e5 && !PRINCIPAL.test(nombre || "") && !NO_SON_DISTRIBUCION.test(nombre || "");
};
