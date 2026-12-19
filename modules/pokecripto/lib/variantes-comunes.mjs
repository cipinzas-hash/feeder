// Variantes con el MISMO formato en todos los juegos (lote variantes, 20-nov-2026).
//
// Una VARIANTE es una forma distinta de la misma carta, con su propio precio. Todas se describen igual: tipo, etiqueta larga,
// etiqueta corta, ícono y orden. Tipos:
//   acabado   Normal · Holo · Reverse · Foil                    (Pokémon, Digimon)
//   patrón    Poké Ball · Master Ball · Logo de tipo · Cosmos…  (Pokémon: reverse con dibujo)
//   sello     Liga · Campeonato · Prerelease · Staff · Torneo   (Pokémon y los demás: casi siempre MÁS CARAS que la base)
//   edición   1ª Edición · Unlimited · Limited                  (Yu-Gi-Oh!, Pokémon antiguo)
//   rareza    UR · SR · ScR · Starlight…                        (Yu-Gi-Oh!: una impresión por rareza en el mismo set/número)
// Sin dependencias (lo usan la pantalla, el bot y las pruebas).

export const TIPOS = {
  sello: { orden: 0, color: "#e6c229" },
  patron: { orden: 1, color: "#9c7cff" },
  acabado: { orden: 2, color: "#5c9cff" },
  rareza: { orden: 3, color: "#4caf80" },
  edicion: { orden: 4, color: "#999999" },
  base: { orden: 5, color: "#777777" },
};

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

// ── Sellos y promos (los que suelen costar más que la base) ────────────────────────────────────────────────
// Se reconocen por el texto entre paréntesis del producto o por el nombre del grupo/set. El orden importa: el primero que calza gana.
const SELLOS = [
  [/regional|national|world|championship|campeonato|top (4|8|16|32)|finalist|winner/, "campeonato", "Campeonato", "🏆"],
  [/30th (celebration|anniversary)/, "aniv30", "30 años", "🎂"],
  [/league|liga|gym challenge|challenge/, "liga", "Liga", "🏅"],
  [/pre-?release/, "prerelease", "Prerelease", "🎟️"],
  [/pokemon center/, "tienda", "Pokémon Center", "🏬"],
  [/toys ?r ?us/, "tienda", "Toys R Us", "🏬"],
  [/general mills/, "tienda", "General Mills", "🏬"],
  [/gamestop/, "tienda", "GameStop", "🏬"],
  [/eb games/, "tienda", "EB Games", "🏬"],
  [/build-?a-?bear/, "tienda", "Build-A-Bear", "🏬"],
  [/costco/, "tienda", "Costco", "🏬"],
  [/black star/, "blackstar", "Black Star", "★"],
  [/staff/, "staff", "Staff", "🛡️"],
  [/pokeween|trick or trade/, "pokeween", "Pokéween", "🎃"],
  [/play! ?pokemon|play ?pokemon|tournament|torneo|participant|promo winner/, "torneo", "Torneo", "🎖️"],
  [/build ?(&|and) ?battle|battle academy|trainer toolkit|holiday|stamp|sello/, "evento", "Evento", "🎫"],
];
// Patrones de reverse con dibujo
const PATRONES = [
  [/master ?ball/, "masterball", "Master Ball", "★"],
  [/poke ?ball/, "pokeball", "Poké Ball", "●"],
  [/energy symbol|energy|type symbol/, "logotipo", "Logo de tipo", "⚡"],
  [/dusk ball/, "duskball", "Dusk Ball", "◐"],
  [/friend ball/, "friendball", "Friend Ball", "♥"],
  [/cosmos/, "cosmos", "Cosmos Holo", "✺"],
  [/cracked ice/, "cracked", "Cracked Ice", "❄"],
  [/tinsel|mirror|galaxy|sunburst|crosshatch|swirl/, "patron", "Patrón", "◈"],
];
// Dibujos y tipos de carta de Pokémon que no son un patrón de reverse (solo se buscan en Pokémon)
const PATRONES_POKE = [
  [/alternate (full )?art|alt art/, "altart", "Arte alternativo", "🎨"],
  [/full art/, "fullart", "Full Art", "▣"],
  [/secret/, "secreta", "Secreta", "✧"],
  [/shiny/, "shiny", "Shiny", "✨"],
  [/delta species/, "delta", "Delta Species", "δ"],
  [/team plasma/, "plasma", "Team Plasma", "⚙"],
  [/love ball/, "loveball", "Love Ball", "♥"],
  [/quick ball/, "quickball", "Quick Ball", "»"],
  [/water web/, "waterweb", "Water Web", "≋"],
];
const ACABADOS = [
  [/reverse/, "reverse", "Reverse Holo", "⟡"],
  [/holo/, "holo", "Holo", "✦"],
  [/foil/, "foil", "Foil", "✦"],
  [/non-?holo|normal/, "normal", "Normal", "○"],
];
const EDICIONES = [
  [/1st edition|first edition/, "1ra", "1ª Edición", "1ª"],
  [/unlimited/, "unl", "Unlimited", "Unl"],
  [/limited/, "ltd", "Limited", "Ltd"],
];
// Grupos (sets) especiales: sus cartas, hasta las comunes, son otra variante aunque se llamen igual (Halloween, Prize Pack, McDonald's…).
const GRUPOS_ESPECIALES = [
  [/trick or trade|halloween|pokeween/, "pokeween", "Halloween", "🎃"],
  [/prize pack/, "prizepack", "Prize Pack", "🏆"],
  [/battle academy/, "academy", "Battle Academy", "🎫"],
  [/mcdonald|burger king/, "regalo", "Promo de comida rápida", "🍟"],
  [/deck exclusives|blister exclusives|southeast asia exclusives/, "exclusiva", "Exclusiva", "🎁"],
];
const RAREZAS = {
  "common": "C", "uncommon": "U", "rare": "R", "super rare": "SR", "ultra rare": "UR", "secret rare": "ScR", "ultimate rare": "UtR", "ghost rare": "GR",
  "starlight rare": "StR", "quarter century secret rare": "QCScR", "platinum secret rare": "PScR", "prismatic secret rare": "PrScR", "gold rare": "GldR",
  "starfoil rare": "SfR", "shatterfoil rare": "ShR", "mosaic rare": "MR", "duel terminal": "DT", "collector's rare": "CR", "prismatic collector's rare": "PrCR",
  "prismatic ultimate rare": "PrUtR", "extra secret rare": "ExScR", "premium gold rare": "PGR", "ultra rare (pharaoh's rare)": "PhR", "double rare": "RR",
  "illustration rare": "IR", "special illustration rare": "SIR", "ace spec rare": "ACE", "hyper rare": "HR", "promo": "Promo", "super": "SR", "secret": "SEC",
};
export const abreviarRareza = r => {
  const k = norm(r);
  if (!k) return "";
  if (RAREZAS[k]) return RAREZAS[k];
  const ini = k.split(" ").filter(w => !["rare", "of", "the"].includes(w)).map(w => w[0].toUpperCase()).join("");
  return ini ? ini + "R" : r;
};
const busca = (lista, texto) => { for (const [re, id, largo, ico] of lista) if (re.test(texto)) return { id, largo, ico }; return null; };

// Describe una variante. Entrada: { juego, sub (subtipo/edición/acabado del producto), rareza, sufijo (texto entre paréntesis del
// nombre del producto), grupo (nombre del set/grupo), precio {market, low, high}, pid }. Devuelve siempre el mismo objeto.
// «Prize Pack Series Cards» → «Prize Pack Series», «Miscellaneous Cards & Products» → «Miscellaneous»
export const grupoCorto = g => String(g || "").replace(/\s*(cards?\s*&\s*products?|series\s+cards?|cards?)\s*$/i, (m, x) => (/series/i.test(x) ? " Series" : "")).replace(/\s+/g, " ").trim();
// ¿Entra a la lista de variantes un producto de OTRO grupo con el mismo nombre y número con total? Sí si es un sello (liga, prerelease, staff, evento…), un patrón
// (Cosmos Holo…) o un producto SIN etiqueta (Prize Pack Series, Deck Exclusives…: el propio grupo es el sello). El resto (reverse y acabados de otro set) no.
export function aceptaDeOtroGrupo({ sufijo = "", grupo = "" } = {}) {
  if (!sufijo) return true;
  const d = describirVariante({ juego: "pokemon", sufijo, grupo, fueraDeSet: true });
  return d.tipo === "sello" || d.tipo === "patron";
}
// Variantes que TCGplayer no rotula pero que se sabe cuáles son (el nombre del producto no trae el sello). Clave: productId.
const ETIQUETAS_MANUALES = {
  729902: "30th Celebration",   // Toxel 067/094 reverse con el logo de los 30 años (mazo Umbreon ex 30th Celebration Battle Deck; TCGplayer: Deck Exclusives)
};
export function describirVariante({ juego = "pokemon", sub = "", rareza = "", sufijo = "", grupo = "", market = null, low = null, high = null, pid = null, fueraDeSet = false } = {}) {
  if (pid != null && ETIQUETAS_MANUALES[pid]) sufijo = [ETIQUETAS_MANUALES[pid], sufijo].filter(Boolean).join(" · ");
  const partes = [];                       // piezas de la etiqueta, de más a menos informativa
  const txt = norm(`${sufijo} ${grupo}`);
  let tipo = "base", clave = "base", icono = "○";
  const textoGrupo = /(league|championship|prerelease|staff|stamp|promo)/.test(norm(grupo)) ? norm(grupo) : "";
  const sello = busca(SELLOS, norm(sufijo)) || (textoGrupo ? busca(SELLOS, textoGrupo) : null);   // «Pokemon League» es Liga aunque el grupo diga «Championship»
  let patron = busca(PATRONES, norm(sufijo));
  if (!patron && juego === "pokemon") { patron = busca(PATRONES_POKE, norm(sufijo)); if (patron && patron.id === "secreta" && /secret/.test(norm(rareza))) patron = null; }
  const simbolo = !patron && juego === "pokemon" && /^([!?]|[a-z]|#\d+)$/i.test(String(sufijo).trim()) ? String(sufijo).trim().toUpperCase() : "";
  const acabado = busca(ACABADOS, norm(sub));
  const edicion = busca(EDICIONES, norm(sub));
  if (sello) { tipo = "sello"; clave = sello.id; icono = sello.ico; partes.push(sello.largo); }
  else if (fueraDeSet && grupo && !patron && !sufijo) { tipo = "sello"; clave = "grp-" + norm(grupo).replace(/\s+/g, "-").slice(0, 24); icono = "🎁"; partes.push(grupoCorto(grupo)); }   // producto de otro grupo sin etiqueta: el grupo es el sello
  if (patron) { if (tipo === "base") { tipo = "patron"; clave = patron.id; icono = patron.ico; } partes.push(patron.largo); }
  if (simbolo) { if (tipo === "base") { tipo = "patron"; clave = "simbolo"; icono = "🔣"; } partes.push(`Símbolo ${simbolo}`); }
  // Digimon: el arte alternativo de una impresión (lib/digimon-grupos.mjs) llega como `sufijo` («Alternative Art», «Parallel»…): se muestra como patrón
  if (juego === "digimon" && sufijo && tipo === "base" && !partes.length) { tipo = "patron"; clave = "arte-" + norm(sufijo).replace(/\s+/g, "-").slice(0, 24); icono = "◈"; partes.push(sufijo); }
  if (acabado && !(acabado.id === "normal" && partes.length)) { if (tipo === "base") { tipo = acabado.id === "normal" ? "base" : "acabado"; clave = acabado.id; icono = acabado.ico; } partes.push(acabado.largo); }
  // Pokémon (13-dic-2026): la rareza real encabeza la etiqueta (antes todo decía «Holo»); el acabado simple sobra cuando ya hay rareza.
  // Sellos de evento: se muestra el nombre real del sello («Prismatic Evolutions Stamp», «Prize Pack Series 6», «Pokeween 2026»).
  if (juego === "pokemon") {
    const ge = busca(GRUPOS_ESPECIALES, norm(grupo));
    const segSello = String(sufijo || "").split(" · ").find(x => /stamp|prize pack|pokeween|trick or trade|halloween|stamped/.test(norm(x)));   // «Prize Pack Series 8 · Cosmos Holo»: solo el tramo del sello
    const txtSello = segSello ? segSello.trim().replace(/pokeween/i, "Pokéween") : "";
    const yaSello = tipo === "sello";
    if ((ge && !yaSello) || txtSello) {
      const nombreSello = txtSello || (ge ? ge.largo : "");
      if (tipo === "base" || tipo === "acabado") { tipo = "sello"; clave = ge ? ge.id : (sello ? sello.id : "evento"); icono = ge ? ge.ico : (sello ? sello.ico : "🎫"); }
      const i = partes.findIndex(p => p === "Evento" || p === "Pokéween");
      if (txtSello && i >= 0) partes.splice(i, 1, txtSello); else if (!yaSello && !partes.some(p => p === nombreSello)) partes.unshift(nombreSello);
      if (ge && txtSello && !norm(txtSello).includes(norm(ge.largo)) && !/prize pack|pokeween/.test(norm(txtSello))) partes.push(ge.largo);
    }
    // Halloween: «Trick or Trade BOOster Bundle 2024» → «Halloween 2024»
    if (ge && ge.id === "pokeween" && yaSello && !txtSello) { const i = partes.findIndex(p => /trick or trade|halloween|pokeween/i.test(p)); if (i >= 0) partes[i] = "Halloween" + ((grupo.match(/\d{4}/) || [""])[0] ? " " + grupo.match(/\d{4}/)[0] : ""); }
    if (rareza) {
      const k = partes.findIndex(p => p === "Holo" || p === "Normal"); if (k >= 0) partes.splice(k, 1);
      partes.unshift(String(rareza).trim());
    }
  }
  const ab = abreviarRareza(rareza);
  if (juego === "yugioh" && ab) { if (tipo === "base") { tipo = "rareza"; clave = "r-" + ab; icono = "◆"; } partes.unshift(ab); }
  if (edicion) { if (tipo === "base") { tipo = "edicion"; clave = edicion.id; icono = edicion.ico; } partes.push(edicion.largo); }
  if (!partes.length) partes.push(sufijo || sub || "Normal");
  const etiqueta = [...new Set(partes)].join(" · ");
  const corta = [...new Set(partes.map(p => (juego === "pokemon" && rareza && p === String(rareza).trim() ? abreviarRareza(rareza) : p === "1ª Edición" ? "1ª" : p === "Reverse Holo" ? "Rev" : p === "Master Ball" ? "Master" : p === "Poké Ball" ? "Ball" : p === "Logo de tipo" ? "Tipo" : p === "Unlimited" ? "Unl" : p === "Limited" ? "Ltd" : /^prize pack series (\d+)$/i.test(p) ? "PP" + p.match(/(\d+)$/)[1] : p)))].slice(0, 2).join(" ");
  return { tipo, clave, icono, etiqueta, corta, color: TIPOS[tipo].color, orden: TIPOS[tipo].orden, sub, rareza, sufijo, pid, market, low, high, esSello: tipo === "sello" };
}

// Ordena variantes: sellos primero (lo más caro/raro), luego patrones, acabados, rarezas, ediciones; dentro, por precio descendente.
export function ordenarVariantes(vs) {
  return [...vs].sort((a, b) => a.orden - b.orden || (b.market ?? -1) - (a.market ?? -1) || String(a.etiqueta).localeCompare(String(b.etiqueta)));
}
// Resumen para la tarjeta: cuántas variantes, rango de precios y cuántas son sellos.
export function resumenVariantes(vs) {
  const ps = vs.map(v => v.market).filter(p => p != null);
  return { n: vs.length, min: ps.length ? Math.min(...ps) : null, max: ps.length ? Math.max(...ps) : null, sellos: vs.filter(v => v.esSello).length };
}
// Veces que cuesta la variante respecto de la base (la más barata sin sello). null si no se puede calcular.
export function multiploSobreBase(v, vs) {
  const base = vs.filter(x => !x.esSello && x.market != null).map(x => x.market);
  if (v.market == null || !base.length) return null;
  const b = Math.min(...base);
  return b > 0 ? Math.round(v.market / b * 10) / 10 : null;
}
