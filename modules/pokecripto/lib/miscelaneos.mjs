// Ediciones no principales (por nombre de grupo de TCGplayer). Quedan fuera los World Championship Decks.
const RX = /promo|mcdonald|league|miscellaneous|deck exclusive|prize pack|trick or trade|jumbo|trainer kit|blister|professor|pop series|countdown|battle academy|first partner|rumble|pikachu world|burger king|best of|trading card game classic|starter set|my first battle/i;
export const esMiscelanea = n => RX.test(n || "") && !/world championship/i.test(n || "");
