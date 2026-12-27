// modules/pokecripto/lib/pricing.mjs es la misma lógica que usa el bot
// (build-pokecripto.mjs) -- se importa acá para que cliente y bot nunca
// diverjan en matching/normalización (issue #9).
import { POKE_BASE, fetchPoke, getPrimaryPrice, normNum, normName, fetchTCGPrice, fetchTCGCandidatos, addSnapshot, refreshPrecio as refreshPrecioCompartido, fuenteCompatible } from "./lib/pricing.mjs";
import { marcarCortes, ultimoSegmento, esMercadoDelgado, serieSuave, extrasSnapshot, historialConMensual, mezclarHistMes } from "./lib/historial.mjs";
import { tcgmatchUrl, fetchJsonSafe } from "../shared/constants.js";
import { Miscelaneos, historialDePrint, FAMILIAS, seriesPP } from "./Miscelaneos.jsx";
import { PanelVariantesPokemon, InsigniasPokemon, SelectorVariantePoke, useVariantesPokemon, useSellosPokemon, varianteBase, marcarConPreguntas } from "./VariantesPokemon.jsx";
import { aplicarVariantePoke, parcheVariante, hermanasDe, esFilaVariante, nuevaConVariante, claveInicial, filaDeVariante, cardIdRaiz } from "./lib/variantes-filas.mjs";
import { fetchDataJson } from "../shared/catalog.js";
import EfectoCarta from "./EfectoCarta.jsx";
import { VISTAS, normVista, gridDe, ratioDe, alturaFicha, abiertoPorDefecto } from "./lib/vistas.mjs";
import { avisoHistorial, histMesDeShard, rutaHist, CAT_JUEGO } from "./lib/historial-pool.mjs";
import { fechaSetISO, fmtFechaSet, compararSetsPorFecha } from "./lib/fechas-sets.mjs";
import { htmlPlaceholders } from "./lib/imprimir.mjs";
import { adjuntarHistorial } from "./historialAlAgregar.js";
import { pendientesDeCambio, filaTiene } from "./lib/juegos.mjs";
import { useEtiquetaSet } from "./AniosSets.jsx";
import { urlsFotoProducto, comparteFoto, urlsMiniDeFila, fotoHdDeFila, pidDeFila } from "./lib/imagen-variante.mjs";
import { mergePreciosBot, colaSinPrecio, planBusquedas, rankCandidatos, mezclarCandidatos, matchAutomatico, mergeOverrides, claveCandidato, urlsFoto, mismoSet } from "./lib/review.mjs";
import { marcarEdicionLocal } from "../shared/localedit.js";
import { esDoubleRare, esAceSpec, carpetaDeCat, carpetaDeInv, invEnCarpeta, invDeCarta, rarezaConocida, sobraPorRareza, entradasFaltantes,
  resumenAvance, agrupaPorNombre, agruparImpresiones, avanceVariantes, sumarAvances, serieColeccion, variacionMensual, mesDe, TOTAL_COLECCIONES, NOMBRES_COLECCIONES } from "./lib/colecciones.mjs";
import { useDesborde } from "../shared/ui.jsx";
import { isDarkCard, POKECRIPTO_WORKER_URL, POKECRIPTO_AUTH_KEY, getPokecriptoAuth, encolarPokecriptoPending, buscarCartas, armarCartaNueva } from "./alta.js";

// ─── PokeLoader ───────────────────────────────────────────────────────────────
function PokeLoader({ active }) {
  const [filled, setFilled] = React.useState(0);
  React.useEffect(()=>{
    if(!active){ setFilled(0); return; }
    setFilled(0);
    let i = 0;
    const iv = setInterval(()=>{ i=(i+1)%9; setFilled(i); }, 350);
    return ()=>clearInterval(iv);
  },[active]);
  const segs = 8, r = 18, cx = 22, cy = 22;
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"24px 0 12px",gap:10}}>
      <svg width={44} height={44} viewBox="0 0 44 44">
        {Array.from({length:segs}).map((_,i)=>{
          const a=(i/segs)*Math.PI*2-Math.PI/2, na=((i+1)/segs)*Math.PI*2-Math.PI/2;
          return <path key={i} d={`M ${cx} ${cy} L ${(cx+r*Math.cos(a)).toFixed(2)} ${(cy+r*Math.sin(a)).toFixed(2)} A ${r} ${r} 0 0 1 ${(cx+r*Math.cos(na)).toFixed(2)} ${(cy+r*Math.sin(na)).toFixed(2)} Z`}
            fill={filled>i?"#111":"#eee"} stroke="#fff" strokeWidth="2" style={{transition:"fill 0.2s"}}/>;
        })}
        <circle cx={cx} cy={cy} r={8} fill="#fff"/>
        <line x1={4} y1={cy} x2={40} y2={cy} stroke={filled>0?"#111":"#ddd"} strokeWidth="1.5"/>
        <circle cx={cx} cy={cy} r={4} fill="#fff" stroke={filled>0?"#111":"#ddd"} strokeWidth="1.5"/>
      </svg>
      <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#bbb",letterSpacing:2,textTransform:"uppercase"}}>buscando</span>
    </div>
  );
}

// ─── DarkArt: ventana de ilustración a color sobre carta en blanco y negro ────
// Pedido 26-sep-2026: mantener el marcador de "no conseguida" (b/n) pero
// dejar reconocible la ilustración para no depender de leer el nombre.
// Técnica: misma imagen duplicada encima, sin filtro, recortada con
// clip-path a la zona de arte. ART_CLIP es una aproximación para frame
// estándar (mayoría de Chaos Rising/Perfect Order) -- las variantes
// full-art/illustration rare (ya hay en el inventario general, ver Hyper
// Rare/Special Illustration Rare) NO calzan con este recorte, el arte les
// ocupa casi toda la carta. Decisión consciente (conversación 26-sep-2026):
// mejor la mayoría bien que ninguna: si hace falta afinar, tocar solo esta
// constante. Ajustar acá primero si algún set nuevo se ve mal encuadrado.
// Solo se usa en lista/grilla (donde hay que identificar entre muchas) --
// el modal de detalle no lo necesita, ahí ya sabés qué carta abriste, y
// el maxHeight+objectFit:"contain" de esa vista mete letterboxing que
// rompería el alineado del recorte.
// Foto que prueba una lista de URLs en orden: si una falla (onError) pasa a la siguiente; si
// ninguna carga muestra `vacio`. key={urls.join("|")} en el uso reinicia el intento al cambiar de carta.
function FotoFB({urls,style,vacio,alt,...resto}){
  const [i,setI]=React.useState(0);
  const lista=urls||[];
  if(i>=lista.length) return vacio||null;
  return <img src={lista[i]} alt={alt||""} referrerPolicy="no-referrer" onError={()=>setI(k=>k+1)} style={style} {...resto}/>;
}
const ART_CLIP = "inset(9% 6% 41% 6%)";
function DarkArt({src,alt,cons,wrapStyle,imgFit,respaldo}){
  const [fallo,setFallo]=React.useState(false);
  if(fallo&&respaldo) src=respaldo;
  const alFallar=()=>{ if(respaldo&&!fallo) setFallo(true); };
  if(cons) return <img src={src} alt={alt} onError={alFallar} style={{...wrapStyle,filter:"none",display:"block"}}/>;
  const base={position:"absolute",inset:0,width:"100%",height:"100%",objectFit:imgFit||"cover",display:"block"};
  return (
    <div style={{position:"relative",overflow:"hidden",...wrapStyle}}>
      <img src={src} alt={alt} onError={alFallar} style={{...base,position:"static",filter:"grayscale(1) brightness(0.6)"}}/>
      <img src={src} alt="" aria-hidden="true" style={{...base,clipPath:ART_CLIP,pointerEvents:"none"}}/>
    </div>
  );
}

// ─── PokeCripto — constantes y helpers ────────────────────────────────────────
// Tipo de cambio (12-oct-2026): antes fijo en 1000, así que todo lo que se veía en pesos era aproximado. Ahora se pide
// el dólar a mindicador.cl una vez por día (cache en localStorage); sin red se usa el último valor conocido y
// 1000 queda solo como último recurso.
const USD_CLP_KEY = "angst-usdclp-v1";
let USD_CLP = (()=>{ try{ const c=JSON.parse(localStorage.getItem(USD_CLP_KEY)||"null"); return c&&c.valor>0?c.valor:1000; }catch(e){ return 1000; } })();
async function cargarUsdClp(){
  const hoyISO=new Date().toISOString().slice(0,10);
  try{ const c=JSON.parse(localStorage.getItem(USD_CLP_KEY)||"null"); if(c&&c.valor>0&&c.fecha===hoyISO){ USD_CLP=c.valor; return USD_CLP; } }catch(e){}
  try{
    const r=await fetch("https://mindicador.cl/api/dolar",{signal:AbortSignal.timeout(8000)});
    const d=await r.json(); const v=d&&d.serie&&d.serie[0]&&d.serie[0].valor;
    if(v>0){ USD_CLP=v; try{ localStorage.setItem(USD_CLP_KEY,JSON.stringify({valor:v,fecha:hoyISO})); }catch(e){} }
  }catch(e){}
  return USD_CLP;
}
const CONDICIONES = ["NM","LP","MP","HP","DMG"];
export const CARPETAS_DEFAULT = ["MLP","Staples & Meta","Dark Collection","Price Watch"];
const CARPETAS_ICONS = {"MLP":"🐴","Para cambio":"🔁","Staples & Meta":"⚡","Dark Collection":"⚫","Price Watch":"🎯","ACE SPEC":"🃏","Cuarteto":"🟣"};
const ESTADOS = {
  hunting:      { label:"hunting",      color:"#7c4dff", bg:"#ede7f6" },
  sin_publicar: { label:"sin publicar", color:"#888",    bg:"#f0f0f0" },
  a_la_venta:   { label:"a la venta",   color:"#2e7d52", bg:"#e8f5e9" },
  vendida:      { label:"vendida",       color:"#555",    bg:"#f5f5f5" },
  en_mano:      { label:"en mano",       color:"#b26a00", bg:"#fff3e0" },
};
// MEGA_SETS (lista hardcodeada de IDs de set) retirada 22-sep-2026: tenía
// "me25" mal para Ascended Heroes (real: "me2pt5") -- causa raíz de que
// Dark Collection nunca encontrara ese set. Dark ahora deriva su lista de
// sets de allSets (fetch real, sin IDs adivinados) filtrado por fecha.
// Sets de promo de la era Mega Evolution — se incluyen por ID fijo porque son
// contenedores que siguen sumando cartas nuevas (ETB exclusives, blister promos)
// sin que su releaseDate de set se actualice, así que el filtro por fecha
// (darkSetsScope, ver effect de "Auto-poblar catálogo dark") los excluiría.
// ⚠️ VERIFICAR ID contra la API real — el mismo tipo de error de tipeo que
// tenía MEGA_SETS ("me25" en vez de "me2pt5") puede estar acá también, sin
// verificar todavía. Si el ID está mal, allSets simplemente no lo contiene
// y este fallback no encuentra nada que agregar (no rompe nada, pero
// tampoco arregla el hueco — hay que corregirlo acá si pasa).
const MEGA_PROMO_SETS = [
  {id:"mep", name:"Mega Evolution Promos", releaseDate:"2025-09-26"},
];
const RESYNC_INTERVAL_MS = 24*60*60*1000; // resync automático de sets ya trackeados, 1x/día

// ── Modelo de estado para el catálogo Dark ──
// Desde esta sesión, Dark Collection deja de guardar precio/estado propios:
// cada carta del catálogo que no está conseguida ES una carta del pool real
// (inv) con estado:"hunting" — mismo mecanismo confiable de snapshots que
// cualquier otra carta. mergeDarkWithInv() junta el catálogo con su carta
// de inv correspondiente y le pone `.estado`; getEstadoDark lee de ahí.
// Los campos `estadoDark`/`conseguida` sueltos son fallback legacy, por si
// se llama sobre una entrada de catálogo cruda (aún no migrada/mergeada).
function getEstadoDark(entry){
  if(!entry) return "hunting";
  if(entry.estado) return entry.estado==="hunting" ? "hunting" : "conseguida";
  if(entry.estadoDark) return entry.estadoDark;
  return entry.conseguida ? "conseguida" : "hunting";
}

export function fmtUSD(n){ return "$"+parseFloat(n||0).toFixed(2); }
// Historial mensual de colecciones (issue #40, 10-nov-2026): etiquetas, variación y gráfico mínimo.
const MESES_ABR=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
function mesLabel(m){ const [a,mm]=String(m||"").split("-"); return (MESES_ABR[(parseInt(mm,10)||1)-1]||"")+" "+a; }
function fmtDeltaUSD(n){ return (n>=0?"+":"−")+"$"+Math.abs(n).toFixed(2); }
function fmtPct(n){ return n==null?"":` (${n>0?"+":""}${n}%)`; }
function colorDelta(n){ return n>0?"#2e9d62":n<0?"#d9534f":"#777"; }
export function VariacionMes({v}){
  const base={fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#666",marginBottom:8,paddingLeft:2};
  if(!v) return <div style={base}>variación mensual: aparece cuando el bot tenga guardado un mes anterior</div>;
  const flecha=v.delta>0?"▲":v.delta<0?"▼":"■";
  return(
    <div style={base}>
      <span style={{color:colorDelta(v.delta),fontWeight:700}}>{flecha} {fmtDeltaUSD(v.delta)}{fmtPct(v.pct)}</span> valor total vs {mesLabel(v.desde)}
      {v.cambioCartas&&<span> · el total de cartas pasó de {v.nAntes} a {v.nAhora}</span>}
    </div>
  );
}
// Barra de completitud de un set (10-nov-2026, pedido de Cristopher: menos números): TODA la barra toma el color del tramo
// en que está (rojo hasta 25%, naranjo hasta 50%, amarillo hasta 75%, verde hasta 99%) y al 100% es dorada, con
// "¡completada!" en la cabecera. Los colores no se van sumando: cambia la barra entera al cruzar de tramo.
const TRAMOS_BARRA=["#d9534f","#f0883e","#e6c229","#2e9d62"];
const ORO_BARRA="linear-gradient(90deg,#b8860b,#ffd54a,#b8860b)";
export function colorBarra(conseguidas,total){
  if(!(total>0)) return TRAMOS_BARRA[0];
  if(conseguidas>=total) return ORO_BARRA;
  return TRAMOS_BARRA[Math.min(3,Math.floor(conseguidas/total*4))];
}
export function BarraSet({conseguidas,total}){
  const pct=total>0?Math.min(100,conseguidas/total*100):0;
  return(
    <div title={`${conseguidas}/${total}`} style={{height:6,background:"#1a1a1a",borderRadius:99,overflow:"hidden",marginBottom:8}}>
      {pct>0&&<div style={{height:"100%",width:`${pct}%`,background:colorBarra(conseguidas,total),borderRadius:99}}/>}
    </div>
  );
}
// Chip discreto de la fila de herramientas de una colección (imprimir / sin precio / variación mensual).
export function ChipHerramienta({onClick,activo,children,title}){
  return <button onClick={onClick} title={title} style={{background:activo?"#2a2a2a":"transparent",border:"1px solid "+(activo?"#555":"#262626"),borderRadius:99,padding:"4px 11px",cursor:"pointer",fontFamily:"'DM Sans',sans-serif",fontSize:11,color:activo?"#ddd":"#888",lineHeight:1.2}}>{children}</button>;
}
// Marco de cada vista de Pokécripto (lineamiento N1/N3, nov-2026): llena el área libre que deja el shell (.app-fit: encabezado,
// pestañas y pie fijos), con scroll interno solo cuando el contenido no cabe. Los paneles absolutos (detalle de carta) se
// posicionan contra este marco, así que tapan solo el módulo y nunca el encabezado, las pestañas ni el pie.
export function MarcoPoke({children,scrollRef}){
  return(
    <div style={{flex:1,minHeight:0,position:"relative",display:"flex",flexDirection:"column",background:"#0a0a0a"}}>
      <div ref={scrollRef} style={{flex:1,minHeight:0,overflowY:"auto",overflowX:"hidden",padding:"16px",boxSizing:"border-box",width:"100%",maxWidth:"var(--ancho-modulo,600px)",margin:"0 auto"}}>
        {children}
      </div>
    </div>
  );
}
// × de las hojas emergentes (nov-2026): arriba a la derecha, igual en todas; el contenedor debe ser position:relative.
export function BotonCerrar({onClick}){
  return <button onClick={onClick} title="cerrar" style={{position:"absolute",top:10,right:14,background:"transparent",border:"none",color:"#777",fontSize:22,cursor:"pointer",padding:4,lineHeight:1,zIndex:2}}>×</button>;
}
// Control segmentado: segmentos iguales a ancho completo (filtros del historial de snapshots).
function Segmentado({items,valor,onChange}){
  return(
    <div style={{display:"flex",border:"1px solid #262626",borderRadius:10,overflow:"hidden"}}>
      {items.map(([k,l],i)=>(
        <button key={k} onClick={()=>onChange(k)} style={{flex:1,padding:"7px 4px",border:"none",borderLeft:i?"1px solid #262626":"none",cursor:"pointer",fontFamily:"'DM Sans',sans-serif",fontSize:11,background:valor===k?"#2a2a2a":"transparent",color:valor===k?"#fff":"#888"}}>{l}</button>
      ))}
    </div>
  );
}
const estiloSelector={flex:1,minWidth:0,background:"#151515",color:"#ddd",border:"1px solid #262626",borderRadius:10,padding:"7px 6px",fontFamily:"'DM Sans',sans-serif",fontSize:12,colorScheme:"dark"};
function Sparkline({valores}){
  if(!valores||valores.length<2) return null;
  const w=200,h=34,min=Math.min(...valores),max=Math.max(...valores),rango=max-min||1;
  const pts=valores.map((v,i)=>`${(i/(valores.length-1)*w).toFixed(1)},${(h-3-(v-min)/rango*(h-6)).toFixed(1)}`).join(" ");
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" style={{display:"block",margin:"6px 0"}}><polyline points={pts} fill="none" stroke="#aac756" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/></svg>;
}
export function HistorialMensual({serie}){
  const filas=serie.map((s,i)=>({...s,pct:i>0&&serie[i-1].v>0?Math.round((s.v-serie[i-1].v)/serie[i-1].v*1000)/10:null})).reverse().slice(0,36);
  const f={fontFamily:"'DM Sans',sans-serif",fontSize:10};
  return(
    <div style={{marginTop:4}}>
      <Sparkline valores={serie.map(s=>s.v)}/>
      {filas.map(r=>(
        <div key={r.mes} style={{...f,display:"flex",justifyContent:"space-between",gap:8,padding:"3px 0",borderTop:"1px solid #1f1f1f",color:"#aaa"}}>
          <span style={{width:58}}>{mesLabel(r.mes)}</span>
          <span style={{flex:1,textAlign:"right"}}>{fmtUSD(r.vc)} / {fmtUSD(r.v)}</span>
          <span style={{width:62,textAlign:"right",color:r.pct==null?"#555":colorDelta(r.pct)}}>{r.pct==null?"—":`${r.pct>0?"+":""}${r.pct}%`}</span>
        </div>
      ))}
      <div style={{...f,fontSize:9,color:"#555",marginTop:4}}>valor conseguido / total de la colección, último valor de cada mes</div>
    </div>
  );
}
// Precio sin actualizar (15-oct-2026): el bot solo usa tcgpricelookup; las cartas que esa fuente no tiene conservan el
// precio de cuando se agregaron. Pasados 7 días sin actualizarse se marcan con ⏳ y los días que lleva ese precio.
function diasDesde(f){ if(!f) return null; const d=Math.round((Date.now()-new Date(String(f).slice(0,10)+"T12:00:00Z"))/86400000); return Number.isFinite(d)?Math.max(0,d):null; }
function precioViejo(c){ if(!c||c.tcgMarket==null||c.estado==="vendida") return false; const d=diasDesde(c.tcgUpdated); return d==null||d>3; }
function marcaViejo(c,fs){ return precioViejo(c)?<div title="Precio sin actualizar hace días" style={{fontFamily:"'DM Sans',sans-serif",fontSize:fs||9,color:"#d9a441"}}>⏳ {diasDesde(c.tcgUpdated)==null?"sin fecha":diasDesde(c.tcgUpdated)+"d"}</div>:null; }
function fmtPokeCLP(n){ return "$"+Math.round((n||0)*USD_CLP).toLocaleString("es-CL"); }
export function fmtDateShort(dk){ if(!dk) return ""; const [,m,d]=dk.split("-"); return `${d}/${m}`; }

// Construye la carta de inv correspondiente a una carta recién descubierta
// del catálogo Dark (o de una colección de ilustrador, ver abajo) — nace en
// estado "hunting" (la querés, no la tenés), en la carpeta que corresponda.
// Desde acá en más es una carta del pool real, con el mismo scheduler de
// precios y la misma ficha que cualquier otra. isDark se mantiene acotado a
// Dark Collection puntual (define badge/estilo propio en otras partes del
// archivo) — las colecciones de ilustrador no lo prenden.
function huntingEntryFromCard(c, s, carpeta="Dark Collection"){
  return {
    id:Date.now().toString()+Math.random().toString(36).slice(2)+"_"+c.id,
    cardId:c.id,name:c.name,
    set:s.name||"",setCode:s.id||"",
    number:c.number||"",rarity:c.rarity||"",artist:c.artist||"",
    image:c.images?.small||"",imageHd:c.images?.large||"",
    tcgMarket:null,tcgLow:null,tcgHigh:null,tcgUpdated:null,
    priceHistory:[],
    costoUSD:0,precioVentaUSD:0,
    condicion:"NM",estado:"hunting",
    carpeta,
    fechaCompra:null,cantidad:1,
    fechaVenta:null,precioVendidoUSD:null,
    notas:"",isDark:carpeta==="Dark Collection",
  };
}

// ── Colecciones automáticas por ilustrador (imita Dark Collection, 22-sep-2026) ──
// A diferencia de Dark (acotada a sets desde la era Mega Evolution), estas
// escanean el catálogo COMPLETO de pokemontcg.io -- "busca desde el
// principio", a pedido explícito de Cristopher -- y se autocompletan cuando
// pokemontcg.io indexa sets nuevos. sui/tayu van con match exacto (nombres
// cortos, alto riesgo de falso positivo si un `artist` compuesto los
// contuviera); el resto con "contiene" por si el campo trae variantes
// (con/sin punto final, varios ilustradores en el mismo campo).
// 26-oct-2026 (issue #27): Shibuzoh, Eri Yamaki y sui se retiraron a pedido de Cristopher (ver CARPETAS_RETIRADAS) y se
// sumaron tres colecciones POR REGLA de carta en vez de por ilustrador: Mega, Tera y Pikachu 30 (aniversario). Comparten
// el mismo escaneo por set (un fetch sirve para todas), por eso el select pide también `supertype` y `subtypes`.
const COLECCIONES_ILUSTRADOR = [
  {carpeta:"tayu",             artist:"tayu",              exact:true},
  {carpeta:"Sachiko Adachi",   artist:"sachiko adachi"},
  {carpeta:"Tomokazu Komiya",  artist:"tomokazu komiya"},
  {carpeta:"Yuka Morii",       artist:"yuka morii"},
  {carpeta:"Asako Ito",        artist:"asako ito"},
  {carpeta:"Mega",             regla:"mega"},
  {carpeta:"Tera",             regla:"tera"},
  {carpeta:"Pikachu 30",       regla:"pikachu30"},
  {carpeta:"ACE SPEC",          regla:"acespec"},
{carpeta:"Cuarteto",          regla:"cuarteto"},   // 21-dic-2026: todas las cartas de Fezandipiti, Munkidori, Okidogi y Pecharunt, en todos los sets
];
const CARPETAS_RETIRADAS = ["Shibuzoh","Eri Yamaki","sui"];
const CAMPOS_COLECCION = "id,name,number,artist,images,supertype,subtypes,rarity";
const esCuarteto = n => /\b(fezandipiti|munkidori|okidogi|pecharunt)\b/i.test(String(n||""));
const esPokemonCarta = c => String(c.supertype||"").toLowerCase().startsWith("pok");
// Era Mega Evolution (8-nov-2026, a pedido de Cristopher: "los mega son solo de megaevolution"): sets me1, me2, me2pt5,
// me3… (id que empieza con "me") o lanzados desde el 26-sep-2025 (me1). Sirve tanto para un set como para una entrada
// del catálogo ({setId, releaseDate}).
const esEraMegaEvolution = (id, releaseDate) => /^me/i.test(String(id||""))||String(releaseDate||"").replace(/\//g,"-")>="2025-09-26";
const REGLAS_COLECCION = {
  // Pokémon Mega de la era Mega Evolution ("Mega Dragalge ex"). Las XY ("M Venusaur-EX") ya no entran. Solo supertype
  // Pokémon: sin esto entrarían entrenadores como "Mega Signal".
  // 9-nov-2026 (issue #39): solo Double Rare (el ex base); fuera full art, illustration rare, special illustration y doradas.
  mega:(c,s)=>esPokemonCarta(c)&&esDoubleRare(c)&&esEraMegaEvolution(s?.id,s?.releaseDate)&&((c.subtypes||[]).some(t=>String(t).toLowerCase()==="mega")||/^Mega\s/i.test(c.name||"")),
  // Cartas Tera de Scarlet & Violet: subtipo "Tera" de pokemontcg.io.
  // Solo Double Rare (9-nov-2026, issue #39).
  tera:(c)=>esPokemonCarta(c)&&esDoubleRare(c)&&(c.subtypes||[]).some(t=>String(t).toLowerCase()==="tera"),
  // Pikachu del set 30th Celebration (me55): las 30 ilustraciones de Pikachu. Sin los ex (8-nov-2026).
  // ACE SPEC desde que existen (todos los sets; 9-nov-2026, issue #39): rareza "ACE SPEC Rare" o subtipo "ACE SPEC".
  acespec:(c)=>esAceSpec(c),
  cuarteto:(c)=>esPokemonCarta(c)&&esCuarteto(c.name),
pikachu30:(c,s)=>s?.id==="me55"&&/^Pikachu\b/i.test(c.name||"")&&!/\bex\b/i.test(c.name||"")&&!(c.subtypes||[]).some(t=>String(t).toLowerCase()==="ex"),
};
// Bajas por cambio de regla (8-nov-2026): cartas que estaban en la colección y ya no cumplen la regla. Solo se quitan las
// que siguen en "hunting" (nunca una que tengas o hayas comprado).
const BAJAS_POR_REGLA = [
  // quitar(d, rareza): la rareza viene del catálogo o de la carta de inventario ("" si no se sabe: entonces no se quita).
  {carpeta:"Mega",       quitar:(d,rar)=>!esEraMegaEvolution(d.setId,d.releaseDate)||sobraPorRareza("Mega",rar)},
  {carpeta:"Tera",       quitar:(d,rar)=>sobraPorRareza("Tera",rar)},
  {carpeta:"Pikachu 30", quitar:d=>/\bex\b/i.test(d.name||"")},
];
function matchIlustrador(card, def, set){
  if(def.regla) return !!REGLAS_COLECCION[def.regla]?.(card,set);
  const a=(card.artist||"").trim().toLowerCase();
  if(!a) return false;
  return def.exact ? a===def.artist : a.includes(def.artist);
}

// ── Métricas de historial ──────────────────────────────────────────────────────
export function computeHistMetrics(history, range){
  const pts = (history||[]).filter(h=>h.market);
  if(!pts.length) return {ath:null,atl:null,athDate:null,atlDate:null,vol:null,volLabel:null,filtered:[]};
  const now = new Date(pts[pts.length-1].date+"T12:00:00");
  let filtered = pts;
  const dias = parseInt(range, 10);
  if(dias){
    const cut = new Date(now); cut.setDate(cut.getDate()-dias);
    filtered = pts.filter(p=>new Date(p.date+"T12:00:00")>=cut);
  }
  if(filtered.length<2) filtered = pts.slice(-2);
  // ATH/ATL sobre todo el historial
  const eh=extremos(pts);
  const ath=eh.vMax, athDate=eh.mx.date, atl=eh.vMin, atlDate=eh.mn.date;
  // Volatilidad: desviación estándar de retornos diarios
  let vol=null, volLabel=null;
  if(pts.length>=3){
    const returns=[];
    for(let i=1;i<pts.length;i++){
      if(pts[i-1].market>0) returns.push((pts[i].market-pts[i-1].market)/pts[i-1].market);
    }
    if(returns.length){
      const mean=returns.reduce((s,r)=>s+r,0)/returns.length;
      const variance=returns.reduce((s,r)=>s+(r-mean)**2,0)/returns.length;
      vol=(Math.sqrt(variance)*100).toFixed(1);
      volLabel=parseFloat(vol)<2?"baja":parseFloat(vol)<5?"media":"alta";
    }
  }
  return {ath,athDate,atl,atlDate,vol,volLabel,filtered};
}

// Variación del último precio contra el snapshot vigente hace N días --
// "para el futuro" (9-sep-2026): el bot recién arrancó, así que con pocos
// días de historial casi todo esto va a mostrar "—" (sin datos todavía).
// Se llena solo a medida que se acumulan snapshots reales, sin tocar nada
// de acá. Ventana = snapshot más reciente CON fecha <= hoy-N días (no el
// más cercano en cualquier dirección) -- "precio vigente hace N días", no
// "el snapshot más próximo a esa fecha aunque sea posterior".
const TIMEFRAME_WINDOWS = [7, 30, 90, 180, 360];

// Máximo y mínimo del período elegido (en meses resumidos usa el máx/mín del mes).
function extremos(pts){
  const alto=p=>p.market, bajo=p=>p.market;
  const mx=pts.reduce((a,p)=>alto(p)>alto(a)?p:a), mn=pts.reduce((a,p)=>bajo(p)<bajo(a)?p:a);
  return {mx,mn,vMax:alto(mx),vMin:bajo(mn)};
}

// ─── Gráfico de precio (13-dic-2026): proporción fija 4:3, línea + área, escala del rango elegido, mira al arrastrar ───
let _gid=0;
export function GraficoPrecio({history, range, onRange, onSelectPoint, precioVenta}){
  const gid=React.useRef(null); if(gid.current==null) gid.current="gp"+(++_gid);
  const [hov,setHov]=React.useState(null);
  const {filtered}=computeHistMetrics(history,range||"todo");
  if(!filtered||filtered.length<2) return null;
  const W=320,H=240,padL=8,padR=46,padT=26,padB=22,iw=W-padL-padR,ih=H-padT-padB;
  const f={fontFamily:"'DM Sans',sans-serif"};
  const first=filtered[0], last=filtered[filtered.length-1];
  const up=last.market>=first.market, col=up?"#2ebd85":"#f6465d";
  const {mx,mn,vMax,vMin}=extremos(filtered);
  const delgado=esMercadoDelgado(history);
  const fechasF=new Set(filtered.map(h=>h.date));
  const linea=delgado?serieSuave(history).filter(h=>fechasF.has(h.date)):filtered;
  const vv=[...linea.map(h=>h.market),vMax,vMin]; if(precioVenta>0&&precioVenta>=Math.min(...vv)*0.7&&precioVenta<=Math.max(...vv)*1.3) vv.push(precioVenta);
  let lo=Math.min(...vv), hi=Math.max(...vv); const pad=(hi-lo||hi*0.1||1)*0.1; lo=Math.max(0,lo-pad); hi=hi+pad;
  const t0=new Date(first.date+"T12:00:00").getTime(), t1=new Date(last.date+"T12:00:00").getTime(), tR=t1-t0||1;
  const px=d=>padL+((new Date(d+"T12:00:00").getTime()-t0)/tR)*iw;
  const py=v=>padT+ih-((v-lo)/(hi-lo))*ih;
  // 4 valores redondos para el eje derecho
  const paso0=(hi-lo)/4, mag=Math.pow(10,Math.floor(Math.log10(paso0||1))), r=paso0/mag, paso=(r<=1?1:r<=2?2:r<=5?5:10)*mag;
  const ticks=[]; for(let v=Math.ceil(lo/paso)*paso; v<=hi; v+=paso) ticks.push(v);
  const dec=paso<1?2:paso<10?1:0, fmt=v=>"$"+v.toFixed(paso<1?2:dec);
  const path=linea.map((h,i)=>`${(i===0||h.corte)?"M":"L"}${px(h.date).toFixed(1)},${py(h.market).toFixed(1)}`).join(" ");
  const tramos=linea.reduce((t,h)=>{ if(!t.length||h.corte) t.push([]); t[t.length-1].push(h); return t; },[]);
  const area=tramos.map(t=>t.map((h,i)=>`${i?"L":"M"}${px(h.date).toFixed(1)},${py(h.market).toFixed(1)}`).join(" ")+` L${px(t[t.length-1].date).toFixed(1)},${padT+ih} L${px(t[0].date).toFixed(1)},${padT+ih} Z`).join(" ");
  const MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const larga=tR>70*864e5;
  const etq=t=>{const d=new Date(t); return larga?`${MES[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`:`${d.getDate()} ${MES[d.getMonth()]}`;};
  const xs=[0,1,2,3].map(k=>({x:padL+iw*k/3,t:t0+tR*k/3})).map((m,i,a)=>({...m,texto:i&&etq(m.t)===etq(a[i-1].t)?"":etq(m.t)}));
  const sobre=new Map(linea.map(h=>[h.date,h.market]));
  const yDe=h=>py(delgado&&sobre.has(h.date)?sobre.get(h.date):h.market);
  const cerca=e=>{const rc=e.currentTarget.getBoundingClientRect(); const mxp=(e.clientX-rc.left)*(W/rc.width); let b=null,bd=1e9; filtered.forEach(h=>{const d=Math.abs(px(h.date)-mxp); if(d<bd){bd=d;b=h;}}); return b;};
  const act=hov||last, pct=(act.market-first.market)/first.market*100;
  const cab=hov?(hov.agg?`${MES[+hov.date.slice(5,7)-1]} ${hov.date.slice(0,4)} · media del mes`:fmtDateShort(hov.date)):`${fmtDateShort(first.date)} → ${fmtDateShort(last.date)}`;
  const ops=[["7d","7D"],["30d","30D"],["90d","90D"],["180d","180D"],["360d","360D"],["todo","Todo"]];
  const etqMM=(p,v,alto)=>{const x=px(p.date), y=py(v), ta=x<padL+40?"start":x>W-padR-40?"end":"middle"; return <g>
    <circle cx={x} cy={y} r="3.5" fill={alto?"#2ebd85":"#f6465d"} stroke="#1a1a1a" strokeWidth="1.5"/>
    <text x={x} y={alto?y-8:y+15} textAnchor={ta} fontSize="10" fontWeight="700" fill={alto?"#2ebd85":"#f6465d"} style={f}>{fmtUSD(v)}</text></g>;};
  return(<div style={{flex:"none"}}>
    <div style={{display:"flex",alignItems:"baseline",gap:8,flexWrap:"wrap"}}>
      <span style={{...f,fontSize:26,fontWeight:700,color:"#fff",lineHeight:1.1}}>{fmtUSD(act.market)}</span>
      <span style={{...f,fontSize:13,fontWeight:700,color:pct>=0?"#2ebd85":"#f6465d"}}>{pct>=0?"+":""}{pct.toFixed(1)}%</span>
    </div>
    <div style={{...f,fontSize:10,color:"#777",marginBottom:6}}>{cab}{delgado&&!hov?" · mercado delgado (línea: mediana 7 d)":""}</div>
    <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
      {ops.map(([k,t])=>{const on=range===k;return <button key={k} onClick={()=>onRange(k)} style={{...f,flex:1,background:"none",border:"none",borderBottom:"2px solid "+(on?"#fff":"transparent"),color:on?"#fff":"#777",fontSize:12,fontWeight:on?700:400,padding:"5px 0",cursor:"pointer"}}>{t}</button>;})}
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",aspectRatio:"4 / 3",display:"block",touchAction:"pan-y",userSelect:"none"}}
      onPointerDown={e=>setHov(cerca(e))} onPointerMove={e=>{ if(e.buttons||e.pointerType==="touch") setHov(cerca(e)); }}
      onPointerUp={()=>{ if(hov&&onSelectPoint) onSelectPoint(hov); setHov(null); }} onPointerLeave={()=>setHov(null)} onPointerCancel={()=>setHov(null)}>
      <defs><linearGradient id={gid.current} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={col} stopOpacity="0.35"/><stop offset="100%" stopColor={col} stopOpacity="0"/></linearGradient></defs>
      {ticks.map(v=><g key={v}><line x1={padL} y1={py(v)} x2={W-padR} y2={py(v)} stroke="#262626" strokeWidth="1"/>
        {Math.abs(py(v)-py(last.market))>11&&<text x={W-padR+4} y={py(v)+3} fontSize="9" fill="#777" style={f}>{fmt(v)}</text>}</g>)}
      {precioVenta>0&&py(precioVenta)>=padT&&py(precioVenta)<=padT+ih&&<g><line x1={padL} y1={py(precioVenta)} x2={W-padR} y2={py(precioVenta)} stroke="#e0b341" strokeWidth="1" strokeDasharray="2,3" opacity="0.8"/>
        <text x={padL+2} y={py(precioVenta)-3} fontSize="9" fill="#e0b341" style={f}>meta {fmtUSD(precioVenta)}</text></g>}
      <path d={area} fill={`url(#${gid.current})`}/>
      <path d={path} fill="none" stroke={col} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
      <line x1={padL} y1={py(last.market)} x2={W-padR} y2={py(last.market)} stroke={col} strokeWidth="1" strokeDasharray="3,3" opacity="0.7"/>
      <rect x={W-padR+1} y={py(last.market)-8} width={padR-2} height="16" rx="3" fill={col}/>
      <text x={W-padR+padR/2} y={py(last.market)+3.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#111" style={f}>{fmtUSD(last.market)}</text>
      {mx!==mn&&etqMM(mx,vMax,true)}{mx!==mn&&etqMM(mn,vMin,false)}
      {xs.map((m,i)=><text key={i} x={m.x} y={H-6} textAnchor={i===0?"start":i===3?"end":"middle"} fontSize="9" fill="#777" style={f}>{m.texto}</text>)}
      {hov&&<g><line x1={px(hov.date)} y1={padT} x2={px(hov.date)} y2={padT+ih} stroke="#aaa" strokeWidth="1" strokeDasharray="3,3"/>
        <line x1={padL} y1={yDe(hov)} x2={W-padR} y2={yDe(hov)} stroke="#aaa" strokeWidth="1" strokeDasharray="3,3"/>
        <circle cx={px(hov.date)} cy={yDe(hov)} r="4.5" fill="#fff" stroke={col} strokeWidth="2"/></g>}
    </svg>
  </div>);
}

// (anterior) Selector de rango con la variación de cada uno, más máximo y mínimo de lo que se ve.
export function RangosPrecio({history, range, onRange}){
  const {filtered}=computeHistMetrics(history,range);
  if(filtered.length<2) return null;
  const deltas=computeTimeframeDeltas(history), {mx,mn,vMax,vMin}=extremos(filtered);
  const ult=filtered[filtered.length-1].market;
  const fecha=p=>p.agg?p.date.slice(0,7):fmtDateShort(p.date);
  const f={fontFamily:"'DM Sans',sans-serif"};
  const ops=[...deltas.map(d=>({k:`${d.days}d`,t:`${d.days}D`,pct:d.pct})),{k:"todo",t:"Todo",pct:null}];
  return(<div style={{flex:"none",marginBottom:4}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:3}}>
      {ops.map(o=>{const on=range===o.k;return(
        <button key={o.k} onClick={()=>onRange(o.k)} style={{...f,fontSize:10,padding:"4px 0",borderRadius:8,cursor:"pointer",border:"1px solid "+(on?"#fff":"#333"),background:on?"#fff":"transparent",color:on?"#111":"#999",whiteSpace:"nowrap"}}>
          {o.t}{o.pct!=null&&<span style={{marginLeft:3,fontSize:9,color:on?(o.pct>=0?"#1b7a4a":"#b33"):(o.pct>=0?"#4caf80":"#e57373")}}>{o.pct>=0?"+":""}{o.pct.toFixed(0)}%</span>}
        </button>);})}
    </div>
    <div style={{...f,fontSize:10,marginTop:4,color:"#888",display:"flex",justifyContent:"space-between",gap:6}}>
      <span style={{color:"#4caf80"}}>máx {fmtUSD(vMax)} · {fecha(mx)}</span>
      <span style={{color:"#e57373"}}>mín {fmtUSD(vMin)} · {fecha(mn)}</span>
      <span>hoy {((ult/vMax-1)*100).toFixed(0)}% / +{((ult/vMin-1)*100).toFixed(0)}%</span>
    </div>
  </div>);
}
export function computeTimeframeDeltas(history){
  // Lote 1 (16-nov-2026): solo se compara dentro del tramo posterior al último corte (la costura entre dos fuentes no es un
  // movimiento del mercado) y, en cartas de mercado delgado (rango bajo-alto muy ancho), con la mediana móvil de 7 días.
  const todos = ultimoSegmento(esMercadoDelgado(history) ? serieSuave(history) : (history||[]));
  if(!todos.length) return [];
  const latest = todos[todos.length-1];
  // 12-oct-2026: solo se compara contra snapshots de la misma fuente (src) que el último; los viejos sin src
  // cuentan como compatibles. Evita los saltos falsos cuando una carta cambia entre pokemontcg.io y tcgpricelookup.
  const pts = todos.filter(p=>fuenteCompatible(p,latest));
  const latestDate = new Date(latest.date+"T12:00:00");
  return TIMEFRAME_WINDOWS.map(days=>{
    const cutoff = new Date(latestDate); cutoff.setDate(cutoff.getDate()-days);
    let ref = null;
    for(const p of pts){
      if(new Date(p.date+"T12:00:00")<=cutoff) ref = p; else break;
    }
    if(!ref){ for(const p of (history||[])){ if(new Date(p.date+"T12:00:00")<=cutoff) ref = p; else break; } }
    if(!ref || ref.market<=0) return {days, pct:null};
    return {days, pct:(latest.market-ref.market)/ref.market*100};
  });
}
export function TimeframeDeltas({history, dark, compact}){
  const deltas = computeTimeframeDeltas(history);
  if(!deltas.length) return null;
  return (
    <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:compact?4:6,marginBottom:compact?0:12}}>
      {deltas.map(({days,pct})=>{
        const up = pct!=null && pct>=0;
        return (
          <div key={days} style={{background:dark?"#1a1a1a":"#fafafa",border:dark?"none":"1px solid #eee",borderRadius:8,padding:compact?"4px 2px":"8px 4px",textAlign:"center"}}>
            <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:8,color:dark?"rgba(255,255,255,0.35)":"#bbb",letterSpacing:0.5,marginBottom:3}}>{days}D</div>
            <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,fontWeight:700,color:pct==null?(dark?"rgba(255,255,255,0.2)":"#ddd"):up?(dark?"#4caf80":"#2e7d52"):"#e53935"}}>
              {pct==null?"—":`${up?"+":""}${pct.toFixed(1)}%`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Gráfico SVG con eje de fecha real ─────────────────────────────────────────
function PriceChart({history, precioVenta, compact, range, onSelectPoint, selectedPoint, size, dark}){
  const pts=(history||[]).filter(h=>h.market);
  if(pts.length<2) return null;
  const metrics=computeHistMetrics(history,range||"todo");
  const filtered=metrics.filtered;
  if(filtered.length<2) return null;
  const padB=compact?8:22, padL=compact?8:36, padR=8, padT=8;   // padL: lugar para los precios del eje
  // `size` ({w,h} medidos por PriceChartFill) hace que el gráfico llene su contenedor; sin él conserva el tamaño fijo de siempre.
  const W=size?size.w:(compact?180:290), H=size?Math.max(60,size.h-padB):(compact?44:90);
  const banda=!compact?filtered.filter(h=>h.agg&&h.low>0&&h.high>0):[];   // meses con media, mínimo y máximo (historial del pool)
  const vals=[...filtered.map(h=>h.market), ...banda.flatMap(h=>[h.low,h.high]), precioVenta].filter(Boolean);
  const minV=Math.min(...vals)*0.93, maxV=Math.max(...vals)*1.07, rng=maxV-minV||1;
  const t0=new Date(filtered[0].date+"T12:00:00").getTime();
  const t1=new Date(filtered[filtered.length-1].date+"T12:00:00").getTime();
  const tRng=t1-t0||1;
  const px=d=>padL+((new Date(d+"T12:00:00").getTime()-t0)/tRng)*(W-padL-padR);
  const py=v=>padT+H-padB-((v-minV)/rng)*(H-padT-padB);
  // Lote 1: la línea no cruza un corte (cambio de fuente/base) y, en mercado delgado, dibuja la mediana móvil de 7 días
  // (los puntos crudos quedan tenues; el dato original no se toca).
  const delgado=esMercadoDelgado(history);
  const fechasF=new Set(filtered.map(h=>h.date));
  const lineaPts=delgado?serieSuave(history).filter(h=>fechasF.has(h.date)):filtered;
  const path=lineaPts.map((h,i)=>`${(i===0||h.corte)?"M":"L"}${px(h.date).toFixed(1)},${py(h.market).toFixed(1)}`).join(" ");
  const cortes=filtered.filter((h,i)=>i>0&&h.corte);
  // Mercado delgado: los puntos van sobre la línea (mediana 7 d), no sueltos a su precio crudo; el precio real de cada día se ve al tocar el punto.
  const sobreLinea=new Map(lineaPts.map(h=>[h.date,h.market]));
  const yDe=h=>py(delgado&&sobreLinea.has(h.date)?sobreLinea.get(h.date):h.market);
  // Marcas del eje X: un día 1 de mes por tick si el rango pasa de ~10 semanas (se espacian para no pasar de ~7); si es corto, 5 fechas parejas
  const MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const marcasX=(()=>{
    if(compact) return [];
    const out=[]; const d0=new Date(t0), d1=new Date(t1);
    if(tRng>70*864e5){
      const meses=[]; for(let y=d0.getFullYear(),m=d0.getMonth()+1;;m++){ if(m>11){m=0;y++;} const t=new Date(y,m,1,12).getTime(); if(t>t1) break; meses.push([y,m]); }
      const paso=Math.max(1,Math.ceil(meses.length/7));
      meses.forEach(([y,m],i)=>{ if(i%paso===0) out.push({d:`${y}-${String(m+1).padStart(2,"0")}-01`,t:(m===0||i===0)?`${MES[m]} '${String(y).slice(2)}`:MES[m]}); });
    } else {
      for(let k=0;k<=4;k++){ const t=new Date(t0+tRng*k/4); const d=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`; out.push({d,t:fmtDateShort(d)}); }
    }
    return out.filter(m=>px(m.d)>=padL-1&&px(m.d)<=W-padR+1);
  })();
  const last=filtered[filtered.length-1];
  const first=filtered[0];
  const up=last.market>=first.market;
  const color=precioVenta?(last.market<precioVenta?"#2e7d52":"#e53935"):(up?"#2e7d52":"#e53935");
  return(
    <svg width={size?W:"100%"} height={H+padB} viewBox={`0 0 ${W} ${H+padB}`} preserveAspectRatio="xMidYMid meet"
      style={{display:"block",maxWidth:size?"none":W,overflow:"visible",cursor:compact?"default":"crosshair"}}
      onClick={compact?null:e=>{
        if(!onSelectPoint) return;
        const rect=e.currentTarget.getBoundingClientRect();
        const mx=(e.clientX-rect.left)*(W/rect.width);
        let closest=null, minDist=999;
        filtered.forEach(h=>{
          const d=Math.abs(px(h.date)-mx);
          if(d<minDist){minDist=d;closest=h;}
        });
        if(closest&&minDist<20) onSelectPoint(closest);
      }}>
      {/* Grid horizontal + precios en el eje */}
      {!compact&&[0.05,0.25,0.5,0.75,0.95].map(f=>{
        const v=minV+f*rng;
        return <g key={f}>{f>0.1&&f<0.9&&<line x1={padL} y1={py(v)} x2={W-padR} y2={py(v)} stroke={dark?"#262626":"#f0f0f0"} strokeWidth="1"/>}
          <text x={padL-4} y={py(v)+3} textAnchor="end" fontSize="8" fontFamily="DM Sans,sans-serif" fill={dark?"#777":"#aaa"}>{fmtUSD(v)}</text></g>;
      })}
      {/* Guías verticales por mes (rango largo) */}
      {!compact&&marcasX.map((m,i)=><line key={"g"+i} x1={px(m.d)} y1={padT} x2={px(m.d)} y2={H-padB} stroke={dark?"#1f1f1f":"#f5f5f5"} strokeWidth="1"/>)}
      {/* Línea precio venta */}
      {precioVenta&&!compact&&<line x1={padL} y1={py(precioVenta)} x2={W-padR} y2={py(precioVenta)}
        stroke={color} strokeWidth="1" strokeDasharray="3,3" opacity="0.5"/>}
      {/* Cortes: marcas verticales donde la línea no se une (cambio de fuente / base) */}
      {!compact&&cortes.map((h,i)=><line key={"c"+i} x1={px(h.date)} y1={padT} x2={px(h.date)} y2={H-padB} stroke={dark?"#555":"#ccc"} strokeWidth="1" strokeDasharray="2,3"><title>Cambio de fuente: la línea no se une a lo anterior</title></line>)}
      {/* Banda mín–máx del mes (media = línea): solo en los puntos mensuales; los snapshots diarios son solo línea */}
      {banda.length>1&&(()=>{
        const grupos=[]; let g=[];
        filtered.forEach(h=>{ if(h.agg&&h.low>0&&h.high>0) g.push(h); else { if(g.length>1) grupos.push(g); g=[]; } }); if(g.length>1) grupos.push(g);
        return grupos.map((gr,i)=>{
          const arriba=gr.map(h=>`${px(h.date).toFixed(1)},${py(h.high).toFixed(1)}`), abajo=[...gr].reverse().map(h=>`${px(h.date).toFixed(1)},${py(h.low).toFixed(1)}`);
          const linea=k=>gr.map((h,j)=>`${j?"L":"M"}${px(h.date).toFixed(1)},${py(h[k]).toFixed(1)}`).join(" ");
          return <g key={"b"+i}><polygon points={[...arriba,...abajo].join(" ")} fill={color} opacity="0.12"/><path d={linea("high")} fill="none" stroke={color} strokeWidth="0.8" strokeDasharray="2,2" opacity="0.5"/><path d={linea("low")} fill="none" stroke={color} strokeWidth="0.8" strokeDasharray="2,2" opacity="0.5"/></g>;
        });
      })()}
      {/* Línea de precio */}
      <path d={path} fill="none" stroke={color} strokeWidth={compact?1.5:2} strokeLinejoin="round" strokeLinecap="round"/>
      {delgado&&!compact&&<text x={padL+2} y={padT+7} fontSize="8" fontFamily="DM Sans,sans-serif" fill={dark?"#777":"#bbb"}>mediana 7 d · mercado delgado · toca un punto para ver el precio real</text>}
      {banda.length>1&&<text x={padL+2} y={padT+(delgado?16:7)} fontSize="8" fontFamily="DM Sans,sans-serif" fill={dark?"#777":"#bbb"}>línea = media del mes · banda = mínimo y máximo</text>}
      {!compact&&(()=>{const e=extremos(filtered);return <g>
        <circle cx={px(e.mx.date)} cy={py(e.vMax)} r="4" fill="#4caf80"/>
        <circle cx={px(e.mn.date)} cy={py(e.vMin)} r="4" fill="#e57373"/></g>;})()}
      {/* Puntos */}
      {filtered.map((h,i)=>{
        const isSel=selectedPoint&&selectedPoint.date===h.date&&selectedPoint.market===h.market;
        return(
          <circle key={i} cx={px(h.date)} cy={yDe(h)} r={isSel?5:compact?1.5:2.5}
            fill={isSel?"#fff":color} stroke={isSel?color:"none"} strokeWidth={isSel?2:0} opacity={1}><title>{h.agg&&h.low>0&&h.high>0?`${h.date.slice(0,7)} · media ${fmtUSD(h.market)} · mín ${fmtUSD(h.low)} · máx ${fmtUSD(h.high)}`:`${h.date} · ${fmtUSD(h.market)}`}</title></circle>
        );
      })}
      {/* Labels eje X */}
      {!compact&&marcasX.map((m,i)=>(
        <text key={"x"+i} x={px(m.d)} y={H+padB-2} textAnchor="middle" fontSize="8" fontFamily="DM Sans,sans-serif" fill={dark?"#777":"#bbb"}>{m.t}</text>
      ))}
      {/* Label último valor */}
      <text x={px(last.date)} y={yDe(last)-5} textAnchor="end"
        fontSize={compact?8:9} fontFamily="DM Sans,sans-serif" fill={color} fontWeight="700">
        {fmtUSD(last.market)}
      </text>
    </svg>
  );
}

// Gráfico que llena su contenedor (ancho y alto; el padre debe ser position:relative): mide el recuadro disponible y dibuja a 1:1, sin deformar textos.
export function PriceChartFill(props){
  const ref=React.useRef(null);
  const [size,setSize]=React.useState(null);
  React.useLayoutEffect(()=>{
    const el=ref.current;
    if(!el) return undefined;
    const medir=()=>{ const w=Math.floor(el.clientWidth), h=Math.floor(el.clientHeight); if(w>40&&h>40) setSize(prev=>(prev&&prev.w===w&&prev.h===h)?prev:{w,h}); };
    medir();
    const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(medir):null;
    if(ro) ro.observe(el);
    return ()=>{ if(ro) ro.disconnect(); };
  },[]);
  return <div ref={ref} style={{position:"absolute",inset:0}}>{size&&<PriceChart {...props} size={size} dark={true}/>}</div>;
}

// ─── PokecriptoPage ─────────────────────────────────────────────────────────────
// Pantalla ÚNICA de Pokécripto para todos los juegos (unificación 22-nov-2026). `juego` por omisión es Pokémon (comportamiento de siempre).
// Los otros juegos usan las mismas carpetas, fichas, estados, Price Watch, historial y ventas; lo propio de Pokémon (sus APIs, el catálogo
// Dark y las colecciones por ilustrador, revisar precio) queda apagado, y el explorador de colecciones y el buscador de cada juego
// llegan por `explorador` y `buscador` (los arma PokecriptoRaiz).
function PokecriptoPage({inventario,saveInventario,carpetas,saveCarpetas,darkCatalogo,saveDarkCatalogo,priceCache,savePriceCache,apiKey,saveApiKey,juego="pokemon",explorador=null,buscador=null,abrirBuscar=null,onBuscarAbierto=null}){
  const esPoke=juego==="pokemon";
  const FIJA1=esPoke?"MLP":"Para cambio";   // la primera carpeta fija: MLP en Pokémon, «Para cambio» en Yu-Gi-Oh! y Digimon
  const inv     = inventario||[];
  const etiquetaSet = useEtiquetaSet(juego);   // «Set (año)»: el año se cruza por nombre de set, no se guarda en cada carta (issue #52)
  // Price Watch siempre existe como carpeta (12-oct-2026): el estado guardado de antes no la traía y, como los valores por
  // defecto solo se usan cuando NO hay nada guardado, nunca aparecía como destino al agregar o editar una carta.
  const cats    = React.useMemo(()=>{ const b=carpetas||[...CARPETAS_DEFAULT]; return b.includes("Price Watch")?b:[...b,"Price Watch"]; },[carpetas]);
  const darkCat = darkCatalogo||[];
  const cache   = priceCache||{};
  const hoy     = new Date().toISOString().slice(0,10);
  // Price Watch (12-oct-2026): lista de seguimiento de precios (staples que sigo, no que tengo). Alerta = el precio
  // vigente bajó o igualó el objetivo que puse.
  const alertasWatch = inv.filter(c=>c.carpeta==="Price Watch"&&c.estado!=="vendida"&&c.precioObjetivo>0&&c.tcgMarket!=null&&c.tcgMarket<=c.precioObjetivo);

  // ── Estado principal ──
  const [view,           setView]           = React.useState(abrirBuscar&&buscador?"buscar":"coleccion");
  React.useEffect(()=>{ if(abrirBuscar){ if(buscador) setView("buscar"); if(onBuscarAbierto) onBuscarAbierto(); } },[abrirBuscar]);   // ➕ Registrar → este juego: abre su buscador
  const [carpetaView,    setCarpetaView]    = React.useState(null); // nombre de carpeta hardcodeada
  // ── Búsqueda por chips (26-sep-2026, a pedido de Cristopher) ──
  // Reemplaza los filtros single-select de abajo. Dos modos:
  // "mostrar" (default: nada visible hasta tocar un chip, lo que aparece
  // es la intersección de los chips activos) y "descartar" (default: todo
  // visible, cada chip tocado saca las cartas que matcheen -- unión, no
  // intersección: "descarto esto Y esto" va sacando de a una, no exige que
  // una carta matchee TODOS los chips para irse). Mismos chips en los dos
  // modos, según pidió Cristopher.
  const [searchMode,    setSearchMode]    = React.useState("mostrar");
  const [chipCarpetas,  setChipCarpetas]  = React.useState(()=>new Set());
  const [chipEstado,    setChipEstado]    = React.useState(()=>new Set()); // "inventariada" | "no_inventariada"
  const [filtrosAbiertos, setFiltrosAbiertos] = React.useState(false);
  function toggleChip(set,setSet,val){ setSet(prev=>{ const n=new Set(prev); n.has(val)?n.delete(val):n.add(val); return n; }); }
  const [sortBy,         setSortBy]         = React.useState("fecha");
  const [sortAsc,        setSortAsc]        = React.useState(false);
  const [poolView,       setPoolView]       = React.useState("lista");
  const [query,          setQuery]          = React.useState("");
  const [results,        setResults]        = React.useState([]);
  const [loading,        setLoading]        = React.useState(false);
  const [searchErr,      setSearchErr]      = React.useState(null);
  const [addingCard,     setAddingCard]     = React.useState(null);
  const [zoomImage,      setZoomImage]      = React.useState(null);
  const [newForm,        setNewForm]        = React.useState({costoUSD:"",precioVentaUSD:"",condicion:"NM",notas:"",fechaCompra:hoy,carpeta:cats[0]||FIJA1,cantidad:1,destino:"inventario"});
  const [vendModal,      setVendModal]      = React.useState(false);
  const [vendPrecio,     setVendPrecio]     = React.useState("");
  const [vendFecha,      setVendFecha]      = React.useState(hoy);
  const [editMode,       setEditMode]       = React.useState(false);
  const [editFields,     setEditFields]     = React.useState({});
  // Tamaño de las caras: S por defecto y se recuerda por dispositivo, con la misma clave que usan Yu-Gi-Oh!/Digimon (`angst-caras-<juego>`)
  const [darkView,       setDarkViewRaw]    = React.useState(()=>{ try{ const v=window.localStorage.getItem("angst-caras-pokemon"); return v?normVista(v):"S"; }catch(e){ return "S"; } });
  const setDarkView=v=>{ try{ window.localStorage.setItem("angst-caras-pokemon",normVista(v)); }catch(e){ /* sin almacenamiento */ } setDarkViewRaw(v); };
  const [varianteNueva,  setVarianteNueva]  = React.useState(null);   // versión elegida al agregar una carta de Pokémon (holo, reverse, sello…)
  React.useEffect(()=>{ setVarianteNueva(null); },[addingCard&&addingCard.id]);
  const [setsInvertidos,  setSetsInvertidos]  = React.useState(()=>new Set());   // sets cuyo plegado se invirtió respecto del valor por defecto
  const [soloSinPrecio,  setSoloSinPrecio]  = React.useState(false); // filtro rápido por carpeta -- cartas con tcgMarket null
  const [dkPanel,         setDkPanel]         = React.useState(false); // 🔎 buscar dentro de la colección (igual que en Yu-Gi-Oh!/Digimon)
  const [dkTexto,         setDkTexto]         = React.useState("");
  const [dkModo,          setDkModo]          = React.useState("todas"); // todas | faltan | tengo
  const [dkSello,         setDkSello]         = React.useState(false);   // 🏅 solo cartas con alguna variante de sello
  const [autocolCarpeta, setAutocolCarpeta] = React.useState(null);
  const [tcgOficial,setTcgOficial]=React.useState(null);   // TCGmatch para la distribución oficial (Price Watch nuevo)
  React.useEffect(()=>{ if(juego!=="pokemon") return; let v=true; fetchJsonSafe(tcgmatchUrl("oficial")).then(d=>{ if(v&&d&&d.items) setTcgOficial(d); }); return ()=>{v=false;}; },[]);
  const [tcgmatch,setTcgmatch]=React.useState(null);   // precios locales (TCGmatch) de las cartas de Price Watch
  React.useEffect(()=>{ let v=true; fetchJsonSafe(tcgmatchUrl("watch")).then(d=>{ if(v&&d&&d.items) setTcgmatch(d); }); return ()=>{v=false;}; },[]);
  const [dkEstMeta,setDkEstMeta]=React.useState(null);   // Fueron meta: rotada | fuera | vigente
  const [dkCerca,setDkCerca]=React.useState(false);   // solo variantes a ≤ 15% de su mínimo histórico
  const [dkEnergias,setDkEnergias]=React.useState(false);   // energías y Code Cards ocultas de entrada
  const [dkSerie,setDkSerie]=React.useState(null);   // subfiltro de serie de Prize Pack
  const [dkSoloEsp,setDkSoloEsp]=React.useState(true);   // Price Watch: oculta comunes, poco comunes y reverse de la distribución oficial
  const [dkFamilia,setDkFamilia]=React.useState(null);   // filtro por familia en Misceláneos
  const [miscLimite,setMiscLimite]=React.useState({});   // cuántas cartas se dibujan por set en Misceláneos
  const [dkTextoIn,setDkTextoIn]=React.useState("");   // lo que se escribe; el filtro real espera una pausa
  React.useEffect(()=>{ const t=setTimeout(()=>setDkTexto(dkTextoIn),250); return ()=>clearTimeout(t); },[dkTextoIn]);
  const [misc, setMisc] = React.useState({entradas:[]});   // prints de todas las ediciones de Misceláneos
  const miscPorId=React.useMemo(()=>new Map(misc.entradas.map(d=>[d.cardId,d])),[misc]);

  // ── Memoria de posición de scroll entre pantallas (26-sep-2026, a pedido
  // de Cristopher) -- antes, volver de la ficha/una carpeta/Dark Collection
  // siempre arrancaba arriba de nuevo. Un listener de scroll guarda la
  // posición actual bajo la "firma" de la pantalla en la que estás; al
  // cambiar de firma (una navegación real), se restaura la que tenía
  // guardada esa pantalla (0 la primera vez que se entra).
  // Con el marco .app-fit el scroll es interno (MarcoPoke), ya no el de la ventana: mainRef apunta al contenedor que scrollea.
  const mainRef = React.useRef(null);
  const scrollPosRef = React.useRef({});
  const lastSigRef = React.useRef(null);
  const navSig = `${view}|${carpetaView||""}|${autocolCarpeta||""}`;
  React.useEffect(()=>{
    if(lastSigRef.current!==null && lastSigRef.current!==navSig){
      const saved=scrollPosRef.current[navSig];
      requestAnimationFrame(()=>{ if(mainRef.current) mainRef.current.scrollTop=saved||0; });
    }
    lastSigRef.current=navSig;
  },[navSig]);
  React.useEffect(()=>{
    const el=mainRef.current;
    if(!el) return undefined;
    const onScroll=()=>{ scrollPosRef.current[navSig]=el.scrollTop; };
    el.addEventListener("scroll",onScroll,{passive:true});
    return ()=>el.removeEventListener("scroll",onScroll);
  },[navSig]);
  const [allSets,        setAllSets]        = React.useState([]);
  const [allSetsLoading, setAllSetsLoading] = React.useState(false);
  const [showAddCarpeta, setShowAddCarpeta] = React.useState(false);
  const [newCarpeta,     setNewCarpeta]     = React.useState("");
  const [historialFecha, setHistorialFecha] = React.useState(null);
  // Filtros de la vista "historial de snapshots" (nov-2026)
  const [histGrupo,   setHistGrupo]   = React.useState("");        // "" = todas; si no, nombre de colección o carpeta
  const [histPeriodo, setHistPeriodo] = React.useState("ultimo");  // "ultimo" | "7" | "30" | "90"
  const [histDir,     setHistDir]     = React.useState("todas");   // todas | suben | bajan | nuevas
  const [histTen,     setHistTen]     = React.useState("todas");   // todas | tengo | faltan
  const [histOrden,   setHistOrden]   = React.useState("cambio");
  // Carpetas y colecciones que el historial de snapshots oculta (se recuerdan en este dispositivo, por juego). Elegir un grupo en el selector lo muestra igual.
  const HIST_OCULTOS_KEY="angst-poke-hist-ocultos-"+juego;
  const [histOcultos,  setHistOcultosS] = React.useState(()=>{ try{ const v=JSON.parse(localStorage.getItem("angst-poke-hist-ocultos-"+juego)||"[]"); return Array.isArray(v)?v:[]; }catch(e){ return []; } });
  const setHistOcultos=lista=>{ setHistOcultosS(lista); try{ localStorage.setItem(HIST_OCULTOS_KEY,JSON.stringify(lista)); }catch(e){} };
  const [histOcultarAbierto,setHistOcultarAbierto]=React.useState(false);
  const [apiKeyInput,    setApiKeyInput]    = React.useState("");
  // ── Revisión de cartas sin precio (3-oct-2026, a pedido de Cristopher) ──
  const [revAbierta,  setRevAbierta]  = React.useState(false);
  const [revSaltadas, setRevSaltadas] = React.useState([]);   // ids saltadas en esta sesión
  const [revCartaId,  setRevCartaId]  = React.useState(null); // carta cuyos candidatos están cargados
  const [revFocoId,   setRevFocoId]   = React.useState(null); // revisar UNA carta puntual (aunque ya tenga precio)
  const [revDatos,    setRevDatos]    = React.useState({cartaId:null,estado:"idle",cands:[],pos:0,planIdx:1,msg:null,total:null});
  const [revImgs,     setRevImgs]     = React.useState({});    // claveCandidato -> {url, exacta}
  const [revCupo,     setRevCupo]     = React.useState(0);     // consultas manuales a tcgpricelookup.com hechas hoy (estimado)
  const [revCont,     setRevCont]     = React.useState({elegidas:0,solas:0});
  const [revAviso,    setRevAviso]    = React.useState(null);
  const [revFallidas, setRevFallidas] = React.useState([]);    // elecciones que no llegaron al Worker: [{id,ov}]
  const revTok = React.useRef(0);                              // descarta respuestas de una búsqueda si ya cambió la carta
  const revCadena = React.useRef(Promise.resolve());          // serializa los guardados al Worker (leer-modificar-escribir)
  const [darkPriceModal, setDarkPriceModal] = React.useState(null);
  const [darkPrecioInput,setDarkPrecioInput]= React.useState("");
  const [darkNotaInput,  setDarkNotaInput]  = React.useState("");
  const [repoblando,     setRepoblando]     = React.useState(false);
  // Ficha
  const [chartRange,     setChartRange]     = React.useState("todo");
  const [selectedPoint,  setSelectedPoint]  = React.useState(null);
  const [selVar,         setSelVar]         = React.useState(null);   // variante elegida en la ficha: {id: referencia abierta, key}
  const [poolHmPoke,     setPoolHmPoke]     = React.useState(null);   // historial mensual (media, mín, máx) de la variante elegida, del pool
  const [confirmDelSnap, setConfirmDelSnap] = React.useState(null);
  const schedAbort = React.useRef(false);
  // Detalle de carta en Dark Collection / pool hunting (cambio 2 de la sesión)
  const [darkDetailId,   setDarkDetailId]   = React.useState(null); // cardId del detalle abierto
  const [darkDetailList, setDarkDetailList] = React.useState([]); // cardIds del set/grilla actual, para las flechas ‹›
  // El detalle unificado vive en darkDetailId: una referencia que es un cardId (colección) o "inv:<id>" (fila de inventario).
  const fichaId=typeof darkDetailId==="string"&&darkDetailId.startsWith("inv:")?darkDetailId.slice(4):null;
  const [zoomExtra, setZoomExtra] = React.useState(null); // línea extra del fullscreen (p. ej. el cambio de precio del historial)
  const [zoomList, setZoomList] = React.useState([]); // cardIds hermanos para navegar el zoom cuando se dispara DIRECTO desde la grilla (sin que haya detalle abierto todavía)
  const [zoomCardId, setZoomCardId] = React.useState(null);
  const [darkDetailRange,setDarkDetailRange]= React.useState("todo");
  // Long-press sobre imagen → fullscreen (cambio 9). Un solo ref porque solo
  // puede haber una presión activa a la vez; el flag `fired` se usa para
  // suprimir el click/tap normal que dispara la acción principal de la fila.
  const pressRef = React.useRef({timer:null, fired:false});
  // Fix 26-sep-2026: antes solo recibía la imagen -- el zoom disparado
  // directo desde la grilla (sin abrir el detalle antes) no tenía forma de
  // saber qué hermanas navegar, así que nunca mostraba flechas ahí. Ahora
  // opcionalmente registra cardId + lista para eso (ver irAZoomDirecto).
  function bindLongPress(imgUrl,cardId,list){
    if(!imgUrl) return {};
    const start=()=>{ pressRef.current.fired=false; clearTimeout(pressRef.current.timer);
      pressRef.current.timer=setTimeout(()=>{ pressRef.current.fired=true; setZoomImage(imgUrl); setZoomCardId(cardId||null); setZoomList(list||[]); setZoomExtra(null); }, 380); };
    const cancel=()=>{ clearTimeout(pressRef.current.timer); };
    return { onTouchStart:start, onTouchEnd:cancel, onTouchMove:cancel, onMouseDown:start, onMouseUp:cancel, onMouseLeave:cancel };
  }
  function guardLongPressClick(fn){
    return (e)=>{ if(pressRef.current.fired){ pressRef.current.fired=false; return; } fn(e); };
  }
  // Resync automático periódico (cambio 6)
  const [resyncStatus,   setResyncStatus]   = React.useState(null);
  const resyncAbort = React.useRef(false);

  // ── Limpieza única + guardia permanente: toda carta debe tener carpeta ──
  // (26-sep-2026, a pedido de Cristopher) Se encontró "Horsea" sin carpeta
  // en el inventario real -- artefacto de datos de antes de que
  // agregarCarta/huntingEntryFromCard garantizaran un default. Esos dos
  // caminos ya siempre asignan carpeta, así que esto es defensivo: si por
  // el motivo que sea aparece otra carta sin carpeta (edición manual del
  // JSON, import, etc.), se le asigna cats[0] en vez de quedar invisible
  // para los chips de carpeta de la búsqueda nueva.
  React.useEffect(()=>{
    const sinCarpeta=inv.filter(c=>!c.carpeta);
    if(!sinCarpeta.length) return;
    const def=cats[0]||FIJA1;
    saveInventario(prev=>(prev||[]).map(c=>c.carpeta?c:{...c,carpeta:def}));
  },[inv,cats]);

  // ── Merge único: "Cambio" pasa a ser "MLP" (26-sep-2026, confirmado por
  // Cristopher: son la misma carpeta para él, dos nombres por accidente).
  // Mueve las cartas y saca "Cambio" de la lista de carpetas para que no
  // quede como chip fantasma con 0 cartas en la búsqueda nueva.
  React.useEffect(()=>{
    const hayCambio=inv.some(c=>c.carpeta==="Cambio");
    if(hayCambio) saveInventario(prev=>(prev||[]).map(c=>c.carpeta==="Cambio"?{...c,carpeta:"MLP"}:c));
    if(cats.includes("Cambio")) saveCarpetas(cats.filter(c=>c!=="Cambio"));
  },[inv,cats]);


  React.useEffect(()=>{
    if(!fichaId) return;
    const c=inv.find(x=>x.id===fichaId);
    if(!c) return;
    setVendPrecio(String(c.precioVentaUSD||""));
    setVendFecha(hoy);
    setEditMode(false);
    setEditFields({costoUSD:c.costoUSD||0,precioVentaUSD:c.precioVentaUSD||0,
      condicion:c.condicion||"NM",notas:c.notas||"",carpeta:c.carpeta||cats[0],
      fechaCompra:c.fechaCompra||hoy,cantidad:c.cantidad||1,precioObjetivo:c.precioObjetivo||""});
    setVendModal(false);
    setSelectedPoint(null);
    setChartRange("todo");
  },[fichaId]);

  // ── Sync modal de detalle Dark — mismo reset que la ficha, para que un
  // punto seleccionado o una confirmación de borrado no se arrastre de una
  // carta a otra al abrir/cerrar el modal. ──
  React.useEffect(()=>{
    if(!darkDetailId) return;
    setSelectedPoint(null);
    setConfirmDelSnap(null);
    setDarkDetailRange("todo");
  },[darkDetailId]);

  // ── Migración: el precio y el estado de Dark Collection pasan a vivir en
  // el pool de cartas real (inv) ──
  // Hasta ahora, tanto el viejo "pool hunting manual" (darkCat+manual:true)
  // como el catálogo Dark real guardaban su propio precio/estado — y por
  // eso nunca acumulaban snapshots de forma confiable ni generaban gráfico
  // (mecanismo paralelo, sin el scheduler robusto del inventario). Desde
  // esta sesión, cada carta del catálogo Dark que no está conseguida ES una
  // carta de `inv` con estado:"hunting" — misma ficha, mismo scheduler,
  // mismo ATH/ATL, mismo borrado de snapshots. Acá migramos una sola vez
  // todo lo que ya existía (manuales + catálogo con precio propio),
  // preservando priceHistory/estado/notas, y dejamos darkCat reducido a
  // solo identidad (cardId/name/número/set) — el resto vive en inv.
  React.useEffect(()=>{
    if(!esPoke) return;
    const invIds=new Set(inv.map(c=>c.cardId));
    const manuales=darkCat.filter(d=>d.manual&&!invIds.has(d.cardId));
    const legacyDark=darkCat.filter(d=>!d.manual&&!invIds.has(d.cardId)&&
      (d.estadoDark||d.conseguida||d.tcgMarket||(d.priceHistory&&d.priceHistory.length)));
    const aMigrar=[...manuales,...legacyDark];
    if(aMigrar.length){
      const nuevasInv=aMigrar.map(d=>({
        id:Date.now().toString()+Math.random().toString(36).slice(2)+"_"+d.cardId,
        cardId:d.cardId,name:d.name,
        set:d.setName||"",setCode:d.setCode||d.setId||"",
        number:d.number||"",rarity:"",
        image:d.image||"",imageHd:d.image||"",
        tcgMarket:d.tcgMarket||null,tcgLow:null,tcgHigh:null,
        tcgUpdated:d.tcgUpdated||null,
        priceHistory:d.priceHistory||[],
        costoUSD:d.manual?0:(d.precioUSD||0),
        precioVentaUSD:d.precioUSD||d.tcgMarket||0,
        condicion:"NM",
        estado: getEstadoDark(d)==="conseguida" ? "sin_publicar" : "hunting",
        carpeta: d.manual?(cats[0]||"MLP"):"Dark Collection",
        fechaCompra:d.fechaConseguida||null,
        cantidad:1,
        fechaVenta:null,precioVendidoUSD:null,
        notas:d.notas||"",isDark:!d.manual,
      }));
      saveInventario(prev=>[...nuevasInv,...(prev||[])]);
    }
    saveDarkCatalogo(prev=>(prev||[]).filter(d=>!d.manual).map(d=>{
      const {estadoDark,conseguida,tcgMarket,tcgLow,tcgHigh,tcgUpdated,priceHistory,precioUSD,notas,fechaConseguida,...limpio}=d;
      return {...limpio, setCode:d.setCode||d.setId||""};
    }));
  },[]);

  // ── Auto-fetch precio en ficha ──
  React.useEffect(()=>{
    if(!fichaId) return;
    const carta=inv.find(c=>c.id===fichaId);
    if(carta&&esPoke&&!carta.tcgcsvKey) refreshPrecio(carta);
  },[fichaId]);

  // ── Auto-poblar catálogo dark con sets nuevos ──
  // El catálogo guarda solo identidad (cardId/name/número/set) — el precio y
  // el estado (hunting/conseguida) viven en la carta de inv correspondiente,
  // que se crea acá mismo en estado "hunting" para que junte snapshots con
  // el mismo scheduler confiable que cualquier otra carta del pool.
  //
  // Migrado de loadDarkSets() a allSets (22-sep-2026, causa raíz real de
  // "Ascended Heroes/30th Anniversary no aparecen"): loadDarkSets() tenía
  // DOS bugs, no uno --
  //  1) MEGA_SETS traía "me25" hardcodeado para Ascended Heroes; el ID real
  //     es "me2pt5" (confirmado contra 3 fuentes externas). Con el ID mal,
  //     el fallback fabricaba un set fantasma que siempre traía 0 cartas.
  //  2) El trigger que llamaba a loadDarkSets() (antes en el effect de
  //     arriba) chequeaba view==="dark"/carpetaView==="Dark Collection" --
  //     condición que dejó de cumplirse el día que Dark pasó a navegar por
  //     autocolCarpeta (commit del menú "Colecciones"), así que la función
  //     dejó de llamarse por completo. Los fixes de paginación de esa
  //     sesión nunca llegaron a correr.
  // Con esto, Dark reusa exactamente el mismo fetch de sets que ya
  // funciona para las 8 de ilustrador (loadAllSets, sin adivinar ningún
  // ID) y solo filtra por fecha del lado del cliente.
  // Fix (22-sep-2026, bug reportado: "cargaron sets previos a mega
  // evolution"): pokemontcg.io guarda releaseDate con BARRAS ("2025/09/26"),
  // no guiones. Comparar como texto contra "2025-09-26" fallaba en serio:
  // '/' (ASCII 47) ordena después que '-' (45), así que CUALQUIER set de
  // 2025 con barra quedaba >= el corte sin importar el mes real -- "2025/03/15"
  // (bien anterior a la era) comparaba como mayor por el separador, antes
  // de siquiera llegar a comparar 03 vs 09. Normalizo a guiones de los dos
  // lados para que la comparación sea real, sin depender de qué separador
  // use el campo de origen.
  const norm=d=>(d||"").replace(/\//g,"-");
  const darkSetsScope=allSets.filter(s=>norm(s.releaseDate)>="2025-09-26"||MEGA_PROMO_SETS.some(p=>p.id===s.id));

  // ── Limpieza única: cartas de Dark de sets pre-era que entraron mal ──
  // (22-sep-2026) El bug de comparación de fechas de arriba dejó pasar
  // sets anteriores al 26-sep-2025 antes de este fix. Sus cartas quedaron
  // en inv como "hunting" en carpeta Dark Collection. Se sacan automático
  // acá, pero SOLO si siguen intactas (estado hunting, nunca tocadas) --
  // si Cristopher ya marcó alguna conseguida o la editó, se conserva.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!allSets.length) return;
    const idsSetsValidos=new Set(darkSetsScope.map(s=>s.id));
    const paraSacar=inv.filter(c=>c.carpeta==="Dark Collection"&&c.estado==="hunting"&&c.costoUSD===0&&!c.notas&&c.setCode&&!idsSetsValidos.has(c.setCode));
    if(!paraSacar.length) return;
    const idsSacar=new Set(paraSacar.map(c=>c.id));
    const cardIdsSacar=new Set(paraSacar.map(c=>c.cardId));
    saveInventario(prev=>(prev||[]).filter(c=>!idsSacar.has(c.id)));
    saveDarkCatalogo(prev=>(prev||[]).filter(d=>!((!d.carpeta||d.carpeta==="Dark Collection")&&cardIdsSacar.has(d.cardId))));
  },[allSets]);
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!darkSetsScope.length) return;
    // Filtrado por carpeta (22-sep-2026): darkCat pasó a ser compartido con
    // las 8 colecciones de ilustrador. Sin este filtro, un set que ya tenga
    // una entrada de ilustrador se marcaría como "ya escaneado" para Dark
    // también, aunque nunca se haya chequeado el criterio real de Darkness.
    const enCat=new Set(darkCat.filter(d=>!d.carpeta||d.carpeta==="Dark Collection").map(d=>d.setId));
    const nuevos=darkSetsScope.filter(s=>!enCat.has(s.id));
    if(!nuevos.length) return;
    let idx=0;
    function siguiente(){
      if(idx>=nuevos.length) return;
      const s=nuevos[idx++];
      fetchPoke(`${POKE_BASE}/cards?q=set.id:${s.id}&select=id,name,number,supertype,subtypes,images,types,attacks,abilities,rules,text&orderBy=number&pageSize=500`)
        .then(data=>{
          const dark=(data.data||[]).filter(isDarkCard);
          if(dark.length){
            const nuevas=dark.map(c=>({
              cardId:c.id,name:c.name,image:c.images?.small||"",
              number:c.number||"",setName:s.name,setId:s.id,setCode:s.id,
              releaseDate:s.releaseDate||"",
            }));
            saveDarkCatalogo(prev=>{
              const ids=new Set((prev||[]).filter(d=>carpetaDeCat(d)==="Dark Collection").map(d=>d.cardId));
              const add=nuevas.filter(n=>!ids.has(n.cardId));
              return add.length?[...(prev||[]),...add]:(prev||[]);
            });
            saveInventario(prev=>{
              const cur=prev||[];
              const ids=new Set(cur.filter(c=>invEnCarpeta([c],c.cardId,"Dark Collection")).map(c=>c.cardId));
              const add=dark.filter(c=>!ids.has(c.id)).map(c=>huntingEntryFromCard(c,s));
              if(add.length) encolarPokecriptoPending(add);
              if(add.length) snapshotInicial(add);
              return add.length?[...cur,...add]:cur;
            });
          }
          setTimeout(siguiente,400);
        }).catch(()=>setTimeout(siguiente,800));
    }
    siguiente();
  },[allSets]);

  // ── Resync automático periódico de sets ya trackeados (cambio 6) ──
  // El "🔄 repoblar" manual sigue existiendo, pero esto corre solo 1x/día sin
  // que Cristopher tenga que acordarse: re-pide las cartas de cada set que ya
  // conocemos y suma las que pokemontcg.io haya indexado con lag, sin tocar
  // el progreso (conseguida/hunting/precio) de las que ya están.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!darkSetsScope.length) return;
    const lastSync=cache._lastResyncDate;
    if(lastSync && (Date.now()-new Date(lastSync).getTime())<RESYNC_INTERVAL_MS) return;
    resyncAbort.current=false;
    setResyncStatus("running");
    let idx=0;
    const sets=[...darkSetsScope];
    function siguiente(){
      if(resyncAbort.current||idx>=sets.length){
        setResyncStatus("done");
        savePriceCache(prev=>({...(prev||{}),_lastResyncDate:new Date().toISOString()}));
        return;
      }
      const s=sets[idx++];
      fetchPoke(`${POKE_BASE}/cards?q=set.id:${s.id}&select=id,name,number,supertype,subtypes,images,types,attacks,abilities,rules,text&orderBy=number&pageSize=500`)
        .then(data=>{
          const dark=(data.data||[]).filter(isDarkCard);
          if(dark.length){
            saveDarkCatalogo(prev=>{
              const cur=prev||[];
              const ids=new Set(cur.filter(d=>carpetaDeCat(d)==="Dark Collection").map(d=>d.cardId));
              const nuevas=dark.filter(c=>!ids.has(c.id)).map(c=>({
                cardId:c.id,name:c.name,image:c.images?.small||"",
                number:c.number||"",setName:s.name,setId:s.id,setCode:s.id,
                releaseDate:s.releaseDate||"",
              }));
              return nuevas.length?[...cur,...nuevas]:cur;
            });
            saveInventario(prev=>{
              const cur=prev||[];
              const ids=new Set(cur.filter(c=>invEnCarpeta([c],c.cardId,"Dark Collection")).map(c=>c.cardId));
              const add=dark.filter(c=>!ids.has(c.id)).map(c=>huntingEntryFromCard(c,s));
              if(add.length) encolarPokecriptoPending(add);
              if(add.length) snapshotInicial(add);
              return add.length?[...cur,...add]:cur;
            });
          }
          setTimeout(siguiente,500);
        }).catch(()=>setTimeout(siguiente,900));
    }
    siguiente();
    return ()=>{ resyncAbort.current=true; };
  },[allSets]);

  // ── Auto-cargar catálogo COMPLETO de sets (colecciones de ilustrador, 22-sep-2026) ──
  // Corrección (mismo día): esto NO puede depender de carpetaView -- ese
  // estado solo lo prenden los 4 íconos hardcodeados del dashboard (línea
  // ~1848). Las carpetas de ilustrador viven en el filtro genérico (cats,
  // carpetaFiltro) y nunca pasan por carpetaView, así que el escaneo nunca
  // arrancaba. (26-sep-2026: ese filtro genérico ahora es el sistema de
  // chips/cats, la lógica de esta nota sigue igual.) Dispara una sola vez
  // al montar el módulo, en vez de esperar una vista dedicada que estas
  // carpetas no tienen.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!allSets.length&&!allSetsLoading) loadAllSets();
  },[]);

  // ── Auto-poblar colecciones de ilustrador con sets nuevos ──
  // Mismo mecanismo que Dark (catálogo=identidad, precio/estado viven en la
  // carta de inv) pero un solo fetch por set sirve para las 8 colecciones a
  // la vez -- se corre matchIlustrador() contra cada carta traída, una vez
  // por definición, en vez de pedir el set 8 veces.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!allSets.length) return;
    const enCat=new Set(darkCat.filter(d=>d.carpeta).map(d=>d.setId+"::"+d.carpeta));
    const pendientes=allSets.filter(s=>COLECCIONES_ILUSTRADOR.some(def=>!enCat.has(s.id+"::"+def.carpeta)));
    if(!pendientes.length) return;
    let idx=0;
    function siguiente(){
      if(idx>=pendientes.length) return;
      const s=pendientes[idx++];
      fetchPoke(`${POKE_BASE}/cards?q=set.id:${s.id}&select=${CAMPOS_COLECCION}&orderBy=number&pageSize=500`)
        .then(data=>{
          const cards=data.data||[];
          COLECCIONES_ILUSTRADOR.forEach(def=>{
            if(enCat.has(s.id+"::"+def.carpeta)) return;
            const match=cards.filter(c=>matchIlustrador(c,def,s));
            if(!match.length) return;
            const nuevas=match.map(c=>({
              cardId:c.id,name:c.name,image:c.images?.small||"",
              number:c.number||"",setName:s.name,setId:s.id,setCode:s.id,
              releaseDate:s.releaseDate||"",carpeta:def.carpeta,artist:c.artist||"",rarity:c.rarity||"",
            }));
            saveDarkCatalogo(prev=>{
              const ids=new Set((prev||[]).map(d=>d.cardId+"::"+(d.carpeta||"Dark Collection")));
              const add=nuevas.filter(n=>!ids.has(n.cardId+"::"+n.carpeta));
              return add.length?[...(prev||[]),...add]:(prev||[]);
            });
            saveInventario(prev=>{
              const cur=prev||[];
              const ids=new Set(cur.filter(c=>invEnCarpeta([c],c.cardId,def.carpeta)).map(c=>c.cardId));
              const add=match.filter(c=>!ids.has(c.id)).map(c=>huntingEntryFromCard(c,s,def.carpeta));
              if(add.length) encolarPokecriptoPending(add);
              if(add.length) snapshotInicial(add);
              return add.length?[...cur,...add]:cur;
            });
          });
          setTimeout(siguiente,400);
        }).catch(()=>setTimeout(siguiente,800));
    }
    siguiente();
  },[allSets]);

  // ── Resync automático periódico de colecciones de ilustrador ──
  // Mismo criterio que el resync de Dark (1x/día, cache key propia para no
  // pisar `_lastResyncDate` de Dark), sobre el catálogo completo de sets.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!allSets.length) return;
    const lastSync=cache._lastResyncIlustradorDate;
    if(lastSync && (Date.now()-new Date(lastSync).getTime())<RESYNC_INTERVAL_MS) return;
    resyncAbort.current=false;
    setResyncStatus("running");
    let idx=0;
    const sets=[...allSets];
    function siguiente(){
      if(resyncAbort.current||idx>=sets.length){
        setResyncStatus("done");
        savePriceCache(prev=>({...(prev||{}),_lastResyncIlustradorDate:new Date().toISOString()}));
        return;
      }
      const s=sets[idx++];
      fetchPoke(`${POKE_BASE}/cards?q=set.id:${s.id}&select=${CAMPOS_COLECCION}&orderBy=number&pageSize=500`)
        .then(data=>{
          const cards=data.data||[];
          COLECCIONES_ILUSTRADOR.forEach(def=>{
            const match=cards.filter(c=>matchIlustrador(c,def,s));
            if(!match.length) return;
            saveDarkCatalogo(prev=>{
              const cur=prev||[];
              const ids=new Set(cur.map(d=>d.cardId+"::"+(d.carpeta||"Dark Collection")));
              const nuevas=match.filter(c=>!ids.has(c.id+"::"+def.carpeta)).map(c=>({
                cardId:c.id,name:c.name,image:c.images?.small||"",
                number:c.number||"",setName:s.name,setId:s.id,setCode:s.id,
                releaseDate:s.releaseDate||"",carpeta:def.carpeta,artist:c.artist||"",rarity:c.rarity||"",
              }));
              return nuevas.length?[...cur,...nuevas]:cur;
            });
            saveInventario(prev=>{
              const cur=prev||[];
              const ids=new Set(cur.filter(c=>invEnCarpeta([c],c.cardId,def.carpeta)).map(c=>c.cardId));
              const add=match.filter(c=>!ids.has(c.id)).map(c=>huntingEntryFromCard(c,s,def.carpeta));
              if(add.length) encolarPokecriptoPending(add);
              if(add.length) snapshotInicial(add);
              return add.length?[...cur,...add]:cur;
            });
          });
          setTimeout(siguiente,500);
        }).catch(()=>setTimeout(siguiente,900));
    }
    siguiente();
    return ()=>{ resyncAbort.current=true; };
  },[allSets]);

  // ── Sync con el bot de precios (issue #9, 7-sep-2026) ──
  // El bot (build-pokecripto.mjs, corre 1x/día en GitHub Actions) es dueño
  // exclusivo de tcgMarket/tcgLow/tcgHigh/tcgUpdated/priceHistory -- nunca
  // toca carpeta/notas/costoUSD/condicion/cantidad/estado, esos siguen
  // siendo del estado local del cliente como siempre. El scheduler de
  // 200/día que vivía acá (comparaba solo contra cache local) queda
  // reemplazado por esto: ya no hace falta que el navegador gaste su
  // propia cuota de tcgpricelookup.com en paralelo al bot.
  const [usdClp, setUsdClp] = React.useState(USD_CLP); // el valor se lee de USD_CLP (módulo); el estado solo fuerza el re-render
  React.useEffect(()=>{ cargarUsdClp().then(v=>setUsdClp(v)); },[]);
  // Persistir Price Watch en las carpetas guardadas (el memo de `cats` solo la agrega en pantalla)
  React.useEffect(()=>{ if(carpetas&&!carpetas.includes("Price Watch")) saveCarpetas([...carpetas,"Price Watch"]); },[carpetas]);
  // ── Baja de colecciones retiradas (26-oct-2026, issue #27) ──
  // Shibuzoh / Eri Yamaki / sui: se quitan del catálogo y de las carpetas y se borran TODAS sus cartas, sin excepciones
  // (Cristopher, 26-oct-2026: "las cartas sueltas se eliminan, sin miedo"; antes se conservaban las con estado distinto o notas).
  // Cada baja se encola como {id,_baja:true} para que el bot la quite también del canónico.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!carpetas||!inventario||!darkCatalogo) return;
    const quitar=inventario.filter(c=>CARPETAS_RETIRADAS.includes(c.carpeta));
    const hayCat=darkCatalogo.some(d=>CARPETAS_RETIRADAS.includes(d.carpeta));
    const idsQuitar=new Set(quitar.map(c=>c.id));
    const carpetasSobran=carpetas.filter(n=>CARPETAS_RETIRADAS.includes(n));
    if(!quitar.length&&!hayCat&&!carpetasSobran.length) return;
    if(hayCat) saveDarkCatalogo(prev=>(prev||[]).filter(d=>!CARPETAS_RETIRADAS.includes(d.carpeta)));
    if(quitar.length){
      saveInventario(prev=>(prev||[]).filter(c=>!idsQuitar.has(c.id)));
      encolarPokecriptoPending(quitar.map(c=>({id:c.id,_baja:true})));
    }
    if(carpetasSobran.length) saveCarpetas(carpetas.filter(n=>!carpetasSobran.includes(n)));
  },[carpetas,inventario,darkCatalogo]);

  // ── Cuarteto (21-dic-2026): las cartas de estos cuatro que estaban en Price Watch pasan a su colección, una sola vez ──
React.useEffect(()=>{
  if(juego!=="pokemon"||!inventario||!darkCatalogo) return;
  let hecho=false; try{ hecho=localStorage.getItem("pokeCuartetoMigrado")==="1"; }catch(e){}
  if(hecho) return;
  if(inventario.some(c=>c.carpeta==="Price Watch"&&esCuarteto(c.name)))
    saveInventario(prev=>(prev||[]).map(c=>c.carpeta==="Price Watch"&&esCuarteto(c.name)?{...c,carpeta:"Cuarteto"}:c));
  try{ localStorage.setItem("pokeCuartetoMigrado","1"); }catch(e){}
},[inventario,darkCatalogo]);   // eslint-disable-line
// ── Baja por cambio de regla (8-nov-2026, issue #37) ──
  // Mega: solo era Mega Evolution (fuera las XY); Pikachu 30: fuera los ex. Mismo mecanismo que la baja de carpetas
  // retiradas, pero solo para cartas en "hunting" y solo las de esa carpeta. Cada baja se encola para que el bot la
  // quite también del canónico.
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!inventario||!darkCatalogo) return;
    const dEnCat=darkCatalogo.filter(d=>BAJAS_POR_REGLA.some(b=>b.carpeta===d.carpeta&&b.quitar(d,rarezaConocida(d,inventario))));
    if(!dEnCat.length) return;
    const claves=new Set(dEnCat.map(d=>d.carpeta+"::"+d.cardId));
    const quitar=inventario.filter(c=>claves.has(c.carpeta+"::"+c.cardId)&&c.estado==="hunting");
    const idsQuitar=new Set(quitar.map(c=>c.id));
    // del catálogo solo salen las que se quitan del inventario (o que ya no están en él); una que ya conseguiste se queda
    const conservar=new Set(inventario.filter(c=>claves.has(c.carpeta+"::"+c.cardId)&&c.estado!=="hunting").map(c=>c.carpeta+"::"+c.cardId));
    saveDarkCatalogo(prev=>(prev||[]).filter(d=>!claves.has(d.carpeta+"::"+d.cardId)||conservar.has(d.carpeta+"::"+d.cardId)));
    if(quitar.length){
      saveInventario(prev=>(prev||[]).filter(c=>!idsQuitar.has(c.id)));
      encolarPokecriptoPending(quitar.map(c=>({id:c.id,_baja:true})));
    }
  },[inventario,darkCatalogo]);

  // ── Rareza de Mega y Tera (9-nov-2026, issue #39) ──
  // Los escaneos viejos no pedían `rarity`: casi todas las cartas de Mega/Tera la tienen vacía y sin ella no se sabe cuáles son
  // Double Rare. Se pide una vez por set (solo id y rareza) y se guarda en el catálogo (identidad de la carta) y en las cartas
  // de inventario que no la tengan. Después, la baja por regla quita lo que no es Double Rare.
  const rarezaIntentada=React.useRef(new Set());
  const rarezaEnCurso=React.useRef(false);
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!inventario||!darkCatalogo||rarezaEnCurso.current) return;
    const sets=[...new Set(darkCatalogo.filter(d=>(d.carpeta==="Mega"||d.carpeta==="Tera")&&d.setId&&!rarezaConocida(d,inventario)&&!rarezaIntentada.current.has(d.setId)).map(d=>d.setId))];
    if(!sets.length) return;
    rarezaEnCurso.current=true;
    (async()=>{
      const rar={};
      try{
        for(const sid of sets){
          try{
            const data=await fetchPoke(`${POKE_BASE}/cards?q=set.id:${sid}&select=id,rarity&pageSize=500`);
            (data.data||[]).forEach(c=>{ if(c.rarity) rar[c.id]=c.rarity; });
            rarezaIntentada.current.add(sid);
          }catch(e){}
          await new Promise(r=>setTimeout(r,350));
        }
      } finally { rarezaEnCurso.current=false; }
      if(!Object.keys(rar).length) return;
      saveDarkCatalogo(prev=>(prev||[]).some(d=>!d.rarity&&rar[d.cardId])?(prev||[]).map(d=>(!d.rarity&&rar[d.cardId])?{...d,rarity:rar[d.cardId]}:d):prev);
      saveInventario(prev=>(prev||[]).some(c=>!c.rarity&&rar[c.cardId])?(prev||[]).map(c=>(!c.rarity&&rar[c.cardId])?{...c,rarity:rar[c.cardId]}:c):prev);
    })();
  },[inventario,darkCatalogo]);

  // ── Una carta de inventario por colección (9-nov-2026, issue #39) ──
  // Antes el escaneo no agregaba una carta si ese cardId ya estaba en cualquier carpeta (una Mega que también es Dark solo
  // existía en una de las dos) y el avance miraba cualquier carpeta. Ahora cada entrada del catálogo tiene su carta en su
  // colección: las que faltaban se crean en hunting (heredan de la hermana rareza, ilustrador, imágenes y último precio).
  // No se crean las que la regla va a dar de baja, ni las de Mega/Tera con rareza todavía desconocida (esperan al efecto de arriba).
  React.useEffect(()=>{
    if(!esPoke) return;
    if(!inventario||!darkCatalogo) return;
    const elegibles=darkCatalogo.filter(d=>{
      const car=carpetaDeCat(d), rar=rarezaConocida(d,inventario);
      if((car==="Mega"||car==="Tera")&&!rar) return false;
      return !BAJAS_POR_REGLA.some(b=>b.carpeta===car&&b.quitar(d,rar));
    });
    if(!entradasFaltantes(elegibles,inventario,()=>"x").length) return;
    saveInventario(prev=>{
      const cur=prev||[];
      const add=entradasFaltantes(elegibles,cur,d=>Date.now().toString()+Math.random().toString(36).slice(2)+"_"+d.cardId);
      if(!add.length) return cur;
      encolarPokecriptoPending(add);
      return [...cur,...add];
    });
  },[inventario,darkCatalogo]);

  const [pokecriptoSyncMsg, setPokecriptoSyncMsg] = React.useState(null);
  function pedirPokecriptoAuth(){
    const v = prompt("Pegá el AUTH_SECRET del Worker (el mismo que Simkl/podcasts, una sola vez, queda solo en este dispositivo):");
    if(v && v.trim()){ try{ localStorage.setItem(POKECRIPTO_AUTH_KEY, v.trim()); }catch(e){} }
    return v && v.trim() ? v.trim() : null;
  }
  // Botón "conectar" (mismo patrón que "🔗 conectar Simkl"): pide el
  // AUTH_SECRET si hace falta y empuja TODO el inventario local a pending
  // una sola vez, así el bot arranca a trabajar con los datos reales de
  // Cristopher en vez de un canónico vacío. Después de esa primera vez, las
  // altas nuevas se encolan solas (agregarCarta / resync Dark Collection).
  async function conectarPokecripto(){
    let auth = getPokecriptoAuth();
    if(!auth) auth = pedirPokecriptoAuth();
    if(!auth) return;
    setPokecriptoSyncMsg("sincronizando...");
    await encolarPokecriptoPending(inv);
    try{ localStorage.setItem("angst-pokecripto-migrated-v1","1"); }catch(e){}
    setPokecriptoSyncMsg("✓ conectado -- el bot va a empezar a traer precios en su próxima corrida");
  }
  const pokecriptoConectado = !!getPokecriptoAuth() && (()=>{ try{ return localStorage.getItem("angst-pokecripto-migrated-v1")==="1"; }catch(e){ return false; } })();
  // Trae los precios más recientes que dejó el bot y los superpone sobre
  // el inventario local -- SOLO los 5 campos de precio, todo lo demás
  // sigue siendo dueño el cliente. Silencioso si todavía no hay auth
  // cargada (no interrumpe con un prompt solo por abrir el módulo).
  React.useEffect(()=>{
    const auth = getPokecriptoAuth();
    if(!auth) return;
    fetch(`${POKECRIPTO_WORKER_URL}?path=pokecripto-inventario.json`, {headers:{"X-Angst-Auth":auth}})
      .then(r=>r.ok?r.json():null)
      .then(remote=>{
        if(!Array.isArray(remote) || !remote.length) return;
        // 3-oct-2026: antes esto superponía también las cartas que el bot NO había podido preciar
        // (tcgMarket null) y borraba al abrir el módulo los precios elegidos a mano. Ahora solo
        // se superpone cuando el bot sí tiene precio (ver lib/review.mjs).
        saveInventario(prev=>mergePreciosBot(prev||[],remote));
      })
      .catch(()=>{});
  },[]);

  // ── Precio ──
  // Refresh de UNA carta con el mismo código que usa el bot (lib/pricing.mjs): respeta la designación manual
  // (tcgOverride), pide por tcgId si la carta ya lo tiene y marca la fuente del snapshot. Antes tenía su propia copia
  // que ignoraba overrides y tcgId, y podía dar un precio distinto al del bot para la misma carta.
  // Issue #48: fuente única. La app no cotiza Pokémon; los precios llegan del bot (TCGplayer).
  async function refreshPrecioSilent(){ return null; }
  // Siempre devuelve {market,low,high}: snapshotInicial lo desestructura. Antes no devolvía nada, el destructuring
  // fallaba con TypeError y el catch vacío lo escondía: ninguna carta nueva recibía su primer snapshot.
  async function refreshPrecio(carta){ const r=await refreshPrecioSilent(carta); return r||{market:null,low:null,high:null}; }

  // ── Dark sets ──
  // (loadDarkSets() retirada 22-sep-2026 -- ver comentario en el effect de
  // "Auto-poblar catálogo dark" más arriba. Dark reusa loadAllSets().)

  // ── Cargar catálogo COMPLETO de sets (colecciones de ilustrador) ──
  // Sin filtro de releaseDate, a diferencia de loadDarkSets -- pagina de
  // verdad (no asume que todo entra en una sola página) porque el total de
  // sets de pokemontcg.io ya pasó el tope de pageSize=250 en un solo pedido.
  async function loadAllSets(){
    setAllSetsLoading(true);
    let sets=[],page=1;
    try{
      while(true){
        const data=await fetchPoke(`${POKE_BASE}/sets?orderBy=-releaseDate&pageSize=250&page=${page}`);
        const batch=data.data||[];
        sets=sets.concat(batch);
        if(batch.length<250||sets.length>=(data.totalCount||0)) break;
        page++;
      }
    }catch(e){}
    setAllSets(sets);
    setAllSetsLoading(false);
  }

  // ── Repoblar Dark Collection preservando progreso ──
  async function repoblarDark(){
    // El progreso (estado/precio/historial/notas) vive en inv, no en darkCat
    // — vaciar el catálogo y dejar que el auto-poblado lo reconstruya no
    // toca esas cartas para nada, se reconectan solas por cardId.
    // OJO: darkCat es compartido con las 8 colecciones de ilustrador desde
    // el 22-sep-2026 — vaciarlo entero las borraría a ellas también. Solo
    // se limpian las entradas de Dark (sin `carpeta` o con "Dark Collection").
    setRepoblando(true);
    saveDarkCatalogo(prev=>(prev||[]).filter(d=>d.carpeta&&d.carpeta!=="Dark Collection"));
    if(!allSets.length) await loadAllSets();
    setTimeout(()=>setRepoblando(false),4000);
  }

  // ── CRUD inventario ──
  function agregarCarta(card){
    const base=armarCartaNueva(card,newForm,cats,hoy);
    const nueva=varianteNueva?nuevaConVariante(base,varianteNueva,hoy,!!newForm.precioVentaUSD):base;   // con la versión elegida: su propio precio e historial
    saveInventario([nueva,...inv]);
    encolarPokecriptoPending([nueva]);
    adjuntarHistorial([nueva],saveInventario,"pokemon",hoy);   // historial completo (3 datos por mes) al registrar; si aún no existe, queda histPend
    setAddingCard(null);
    setNewForm({costoUSD:"",precioVentaUSD:"",condicion:"NM",notas:"",fechaCompra:hoy,carpeta:cats[0],cantidad:1,destino:"inventario",precioObjetivo:""});
    setView("coleccion");
  }
  // Variantes de Pokémon como ejemplares (unificación 22-nov-2026): ver lib/variantes-filas.mjs
  function marcarVariante(fila,v,accion,costo){
    const next=aplicarVariantePoke(inv,{fila,v,accion,hoy,costo});
    if(next===inv) return;
    saveInventario(next);
    const nuevas=pendientesDeCambio(inv,next).filter(c=>c._baja||!inv.some(x=>x.id===c.id));
    const cambios=[...nuevas,...parcheVariante(inv,next)];
    if(cambios.length) encolarPokecriptoPending(cambios);
    // Cada variante lleva SU historial: las filas nuevas, las promovidas y las que reciben la variante («es mi carta») pierden el histMes de la carta base
    // (que era de otro producto) y lo traen del archivo de su propio producto.
    const cambiaron=next.filter(x=>esFilaVariante(x)&&(()=>{ const a=inv.find(y=>y.id===x.id); return !a||a.tcgcsvKey!==x.tcgcsvKey; })())
      .map(({histMes,histHasta,histPend,histSin,...r})=>r);
    if(cambiaron.length){
      const ids=new Map(cambiaron.map(r=>[r.id,r]));
      saveInventario(prev=>(prev||[]).map(f=>ids.get(f.id)||f));
      adjuntarHistorial(cambiaron,saveInventario,"pokemon",hoy);
    }
    if(!next.some(x=>x.id===fila.id)) setDarkDetailId(null);   // quité el ejemplar que tenía abierto
  }
  function updCarta(id,fields){ saveInventario(inv.map(c=>c.id===id?{...c,...fields}:c)); }
  function deleteCarta(id){ saveInventario(inv.filter(c=>c.id!==id)); setView("coleccion"); }
  function marcarVendida(id,precio,fecha){ updCarta(id,{estado:"vendida",precioVendidoUSD:parseFloat(precio)||0,fechaVenta:fecha||hoy}); }
  function addCarpeta(){ if(!newCarpeta.trim()) return; saveCarpetas([...cats,newCarpeta.trim()]); setNewCarpeta(""); setShowAddCarpeta(false); }

  function deleteSnapshot(carta, snap){
    const newHist=(carta.priceHistory||[]).filter(h=>!(h.date===snap.date&&h.market===snap.market));
    updCarta(carta.id,{priceHistory:newHist,tcgMarket:newHist.length?newHist[newHist.length-1].market:null});
    setSelectedPoint(null);
    setConfirmDelSnap(null);
  }

  // ── Dark Collection: junta el catálogo (cardId/name/número/set) con su
  // carta de inv correspondiente (estado/precio/historial/imagen) — desde
  // esta sesión el catálogo NO guarda precio propio, todo vive en inv para
  // que use el mismo mecanismo confiable de snapshots que cualquier carta. ──
  // La entrada del catálogo de una carta en la colección abierta (la misma carta puede estar en dos colecciones); sin
  // colección abierta (historial, zoom suelto), la primera.
  function catDeCarta(cardId){
    if(String(cardId).startsWith("misc-")) return miscPorId.get(cardId);
    return darkCat.find(d=>d.cardId===cardId&&(!autocolCarpeta||carpetaDeCat(d)===autocolCarpeta))||darkCat.find(d=>d.cardId===cardId);
  }
  // Cada colección es individual (issue #39): la carta de inventario es la de SU colección, nunca la de otra.
  function mergeDarkWithInv(catalogEntry){
    if(catalogEntry.tcgcsvKey&&String(catalogEntry.cardId).startsWith("misc-")){   // cada print es su propia carta: se cruza por producto
      return {...catalogEntry,id:null,estado:"hunting",notas:"",precioUSD:null};
    }
    const invMatch=invEnCarpeta(inv,catalogEntry.cardId,carpetaDeCat(catalogEntry));
    if(!invMatch) return {...catalogEntry, id:null, estado:"hunting", tcgMarket:null, tcgLow:null, tcgHigh:null, priceHistory:[], notas:"", precioUSD:null};
    return {
      ...catalogEntry,
      id:invMatch.id,
      image:invMatch.image||catalogEntry.image,
      imageHd:invMatch.imageHd||catalogEntry.image,
      imagenOriginal:invMatch.image||catalogEntry.image,
      tcgMarket:invMatch.tcgMarket??null,
      codigo:invMatch.codigo||"",precioSinRef:!!invMatch.precioSinRef,tcgcsvPid:invMatch.tcgcsvPid||null,precioProd:invMatch.precioProd||null,
      tcgLow:invMatch.tcgLow??null,
      tcgHigh:invMatch.tcgHigh??null,
      priceHistory:invMatch.priceHistory||[],
      notas:invMatch.notas||"",
      precioUSD:invMatch.costoUSD??null,
      estado:invMatch.estado,
    };
  }

  // Navegación compartida ‹› entre cartas de la carpeta -- usada tanto por
  // las flechas del modal de detalle como por las del zoom de imagen
  // (22-sep-2026, a pedido de Cristopher: "desde el arte en grande también
  // se pueda avanzar"). Si el zoom está abierto, lo refresca con la imagen
  // de la carta nueva en vez de cerrarlo.
  // Placeholders A4 imprimibles (23-sep-2026, a pedido de Cristopher: "fijar
  // el espacio en la carpeta mientras consigo las copias genuinas").
  // v2 (mismo día, el intento con #pokecripto-print-root + @media print
  // falló -- Cristopher mandó el PDF y era la pantalla entera capturada,
  // las reglas de aislamiento no tuvieron ningún efecto). En vez de pelear
  // con CSS para ocultar el resto de una SPA de una sola página, abre una
  // ventana nueva con un documento HTML propio y limpio -- no hay nada que
  // ocultar porque no hay nada más ahí adentro. window.open() sincrónico
  // (sin await/setTimeout de por medio) para no chocar con el bloqueador
  // de pop-ups de mobile, que solo deja pasar los que salen directo de un
  // click. Espera a que las imágenes carguen (son de pokemontcg.io, otro
  // origen) antes de llamar a print() desde adentro de la ventana nueva.
  // v3 (8-nov-2026, issue #35, a pedido de Cristopher): hoja de papel 19x25 cm
  // horizontal (250x190 mm), cartas al tamaño original 63x88 mm, 3 columnas x
  // 2 filas = 6 por hoja. Etiqueta SOBRE la carta en 3 líneas: colección
  // (carpeta), set y #número/total del set (printedTotal sale de allSets, sin
  // consultas extra). Nombres largos pasan a dos líneas, nunca se cortan.
  // Orden: fecha de lanzamiento del set ascendente y luego número (natural),
  // para que las hojas queden como la carpeta física. Se usa tanto para
  // "imprimir faltantes" como para "imprimir todas".
  function imprimirPlaceholders(cartas,cat,tipo){
    const w=window.open("","_blank");
    if(!w){ alert("El navegador bloqueó la ventana de impresión — revisá el bloqueador de pop-ups para este sitio e intentá de nuevo."); return; }
    const totalDeSet=d=>{ const st=allSets.find(x=>x.id===d.setId); return st?.printedTotal||st?.total||null; };
    const numFmt=d=>{
      const n=String(d.number||"");
      const num=/^\d+$/.test(n)?n.padStart(3,"0"):n;
      const t=totalDeSet(d);
      return "#"+num+(t?"/"+String(t).padStart(3,"0"):"");
    };
    const ordenadas=[...cartas].sort((a,b)=>
      String(a.releaseDate||"").localeCompare(String(b.releaseDate||""))
      ||String(a.setName||"").localeCompare(String(b.setName||""))
      ||String(a.number||"").localeCompare(String(b.number||""),undefined,{numeric:true}));
    // plantilla única de los tres juegos (lib/imprimir.mjs)
    const html=htmlPlaceholders({titulo:cat,tipo:tipo||"placeholders",ancho:63,alto:88,
      cartas:ordenadas.map(d=>({image:d.id?fotoHdDeFila(d):(d.imageHd||d.image),col:d.carpeta||"Dark Collection",set:etiquetaSet(d.setName||d.setId||"",d.releaseDate),num:d.codigo?`${numFmt(d)} · ${d.codigo}`:numFmt(d)}))});
    w.document.open(); w.document.write(html); w.document.close();
  }
  // Imagen de una carta por cardId, sea de Dark/ilustrador (vía catálogo) o
  // comprada normal (vía inv directo) -- compartido por irADetalle e
  // irAZoomDirecto, antes estaba duplicado inline.
  function imagenDeCard(ref){
    const r=resolverDetalle(ref);
    return r?fotoHdDeFila(r.detalle):null;
  }
  // Abre el detalle unificado de una fila de inventario (carpeta / Price Watch / historial); `ids` son los .id de sus hermanas.
  function abrirDetalleInv(id,ids){ setDarkDetailId("inv:"+id); setDarkDetailList((ids&&ids.length?ids:[id]).map(i=>"inv:"+i)); }
  function irADetalle(delta){
    const idx=darkDetailList.indexOf(darkDetailId);
    if(idx<0||!darkDetailList.length) return;
    const nextId=darkDetailList[(idx+delta+darkDetailList.length)%darkDetailList.length];
    setDarkDetailId(nextId); setDarkDetailRange("todo"); setSelectedPoint(null);
    if(zoomImage){
      setZoomCardId(nextId);
      const img=imagenDeCard(nextId);
      if(img) setZoomImage(img);
    }
  }
  // Zoom disparado directo desde una grilla/lista, SIN pasar por el detalle
  // (26-sep-2026, a pedido de Cristopher). No toca darkDetailId a propósito:
  // si lo tocara, al cerrar el zoom aparecería de golpe el detalle completo,
  // que no es lo que se esperaba al solo querer ver la ilustración.
  function irAZoomDirecto(delta){
    const idx=zoomList.indexOf(zoomCardId);
    if(idx<0||!zoomList.length) return;
    const nextId=zoomList[(idx+delta+zoomList.length)%zoomList.length];
    setZoomCardId(nextId);
    const img=imagenDeCard(nextId);
    if(img) setZoomImage(img);
  }
  // Une los dos casos para los botones ‹› del zoom "crudo" (el de
  // renderDarkCatalogo y el de la Colección plana): si ya había un detalle
  // abierto cuando se apretó zoom, navega ESE (comportamiento de siempre);
  // si el zoom se disparó directo desde la grilla, navega la lista liviana.
  function irAZoomOSea(delta){ if(darkDetailId) irADetalle(delta); else irAZoomDirecto(delta); }
  // Snapshot inicial para cartas recién descubiertas (22-sep-2026, a pedido
  // de Cristopher: "poder identificar rápidamente cuáles no se encuentran").
  // Antes había que esperar la corrida diaria del bot para saber si una
  // carta tenía precio real o no. Corre en background, secuencial con
  // pausa (mismo criterio de throttle que el resto del archivo) para no
  // sumarle presión al límite de pokemontcg.io -- las cartas ya se ven en
  // pantalla (hunting/gris) apenas se descubren, esto solo les completa el
  // precio un poco después. Si no encuentra precio, tcgMarket queda en
  // null -- esa ausencia ES la señal de "no se encuentra" que pidió.
  async function snapshotInicial(nuevas){
    for(const c of nuevas){
      try{
        // refreshPrecio ya guarda el precio y el snapshot (con su fuente); acá solo hay que esperarlo.
        await refreshPrecio(c);
      }catch(e){}
      await new Promise(r=>setTimeout(r,350));
    }
  }
  function toggleDark(cardId){
    const invMatch=invDeCarta(inv,cardId,autocolCarpeta);
    if(!invMatch) return;
    if(invMatch.estado==="hunting"){
      setDarkPrecioInput(""); setDarkNotaInput(invMatch.notas||""); setDarkPriceModal(cardId);
    } else {
      updCarta(invMatch.id,{estado:"hunting",costoUSD:0,fechaCompra:null});
    }
  }
  function saveDarkModal(){
    if(!darkPriceModal) return;
    const invMatch=invDeCarta(inv,darkPriceModal,autocolCarpeta);
    if(invMatch){
      updCarta(invMatch.id,{
        estado:"sin_publicar",
        costoUSD:parseFloat(darkPrecioInput)||0,
        notas:darkNotaInput,
        fechaCompra:invMatch.fechaCompra||hoy,
      });
    }
    setDarkPriceModal(null);
  }

  // ── Búsqueda ──
  async function doSearch(){
    const q=query.trim(); if(!q) return;
    setLoading(true); setSearchErr(null); setResults([]);
    try{
      const cards=await buscarCartas(q);
      setResults(cards);
      if(!cards.length) setSearchErr(`Sin resultados para "${q}"`);
      // 12-oct-2026: antes esto lanzaba una consulta a tcgpricelookup.com POR CADA resultado (hasta 24 por búsqueda),
      // con la misma API key y el mismo cupo diario (100) que usa el bot. El precio que se muestra ya viene en la
      // respuesta de pokemontcg.io (campo tcgplayer); tcgpricelookup se usa solo cuando se refresca una carta concreta.
    }catch(e){ setSearchErr("Error de conexión"); }
    setLoading(false);
  }

  // ── Métricas globales ──
  const activas=inv.filter(c=>c.estado!=="vendida"&&c.estado!=="hunting");
  const huntingCards=inv.filter(c=>c.estado==="hunting");
  const vendidas=inv.filter(c=>c.estado==="vendida");
  const invTotal=activas.reduce((s,c)=>s+(c.costoUSD||0),0);
  const valorEstim=activas.reduce((s,c)=>s+(c.precioVentaUSD||0)*(c.cantidad||1),0);
  const gananciaReal=vendidas.reduce((s,c)=>s+((c.precioVendidoUSD||0)-(c.costoUSD||0)),0);

  // ── Filtrado y ordenamiento del pool ──
  const filtradas=(()=>{
    const hayChips = chipCarpetas.size>0 || chipEstado.size>0;
    const estadoDe = c=>c.estado==="hunting"?"no_inventariada":"inventariada";
    let f;
    if(searchMode==="mostrar"){
      f = !hayChips ? [] : inv.filter(c=>
        (chipCarpetas.size===0||chipCarpetas.has(c.carpeta)) &&
        (chipEstado.size===0||chipEstado.has(estadoDe(c)))
      );
    } else { // descartar: arranca con todo, cada chip activo saca (unión, no intersección)
      f = !hayChips ? inv : inv.filter(c=>
        !(chipCarpetas.has(c.carpeta) || chipEstado.has(estadoDe(c)))
      );
    }
    f=[...f].sort((a,b)=>{
      let v=0;
      if(sortBy==="nombre") v=a.name.localeCompare(b.name);
      else if(sortBy==="precio") v=(b.precioVentaUSD||0)-(a.precioVentaUSD||0);
      else if(sortBy==="sin_precio") v=(a.precioVentaUSD?1:0)-(b.precioVentaUSD?1:0); // sin precio (0) antes que con precio (1)
      else v=(b.fechaCompra||"").localeCompare(a.fechaCompra||"");
      return sortAsc?-v:v;
    });
    return f;
  })();

  function toggleSort(key){
    if(sortBy===key) setSortAsc(a=>!a);
    else { setSortBy(key); setSortAsc(false); }
  }

  // ── DarkCard, modal de precio y modal de detalle — compartidos entre la
  // vista Dark Collection y la sección "Hunting" de la vista Colección general.
  // Precio de mercado visible en TODO el catálogo — se muestra tanto en
  // hunting como en conseguida, para decidir si conviene salir a buscar la
  // carta según el precio de referencia.
  function DarkCard({d,list}){
    const info=String(d.cardId).startsWith("misc-"), cons=info||getEstadoDark(d)==="conseguida";
    if(d.impresiones) list=d.impresiones.map(x=>x.cardId);   // entrada con varias impresiones: ‹› recorre sus impresiones
    const abrir=guardLongPressClick(()=>{setDarkDetailId(d.cardId);setDarkDetailList(list||[]);});
    const fotoMini=d.id?urlsMiniDeFila(d)[0]:d.image, fotoRes=d.imagenOriginal||d.image;   // con fila: la foto de SU producto (pool general y carpetas)
    const press=bindLongPress(d.id?fotoHdDeFila(d):(d.imageHd||d.image),d.cardId,list);
    if(normVista(darkView)==="lista") return(
      <div onClick={abrir} {...press} style={{display:"flex",alignItems:"center",gap:8,padding:"7px 0",borderBottom:"1px solid #1f1f1f",cursor:"pointer"}}>
        {d.image&&<DarkArt src={fotoMini} respaldo={fotoRes} alt={d.name} cons={cons} wrapStyle={{width:36,borderRadius:4,flexShrink:0}}/>}
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:13,color:cons?"#fff":"#888",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",fontWeight:cons?600:400}}>{d.name}</div>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#666",marginBottom:2}}>#{d.number}{d.nTotal>1?` · ${d.nTengo}/${d.nTotal}${d.sinAsignar>0?" ? sin asignar":""}`:""}</div>
          <InsigniasPokemon set={d.setName||d.set} number={d.number} name={d.name} view="lista" tengo={poseidasPoke.get(d.cardId)}/>
        </div>
        {d.tcgMarket&&<div style={{fontFamily:"'Caveat',cursive",fontSize:14,fontWeight:700,color:"#5c9cff",flexShrink:0}}>{fmtUSD(d.tcgMarket)}</div>}
        {!info&&<div style={{width:18,height:18,borderRadius:"50%",border:`1.5px solid ${cons?"#2e7d52":"#e53935"}`,background:cons?"#2e7d52":"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          {cons&&<span style={{color:"#fff",fontSize:9,fontWeight:700}}>✓</span>}
        </div>}
      </div>
    );
    const isSmall=normVista(darkView)==="S";
    return(
      <div onClick={abrir} {...press}
        style={{position:"relative",cursor:"pointer",borderRadius:isSmall?6:8,overflow:"hidden",
          border:info?"2px solid #222":cons?"2px solid #2e7d52":"2px solid #e53935",
          boxShadow:info?"none":cons?"0 2px 8px rgba(46,125,82,0.3)":"0 2px 8px rgba(229,57,53,0.3)"}}>
        {d.image
          ?<DarkArt src={fotoMini} respaldo={fotoRes} alt={d.name} cons={cons} wrapStyle={{width:"100%"}}/>
          :<div style={{aspectRatio:String(ratioDe(juego)),background:"#1a1a1a",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>⚫</div>
        }
        {cons&&!info&&<div style={{position:"absolute",top:2,right:2,background:"#2e7d52",borderRadius:"50%",width:isSmall?12:16,height:isSmall?12:16,display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span style={{color:"#fff",fontSize:isSmall?7:9,fontWeight:700}}>✓</span>
        </div>}
        {d.nTotal>1&&<div style={{position:"absolute",top:2,left:2,background:"rgba(0,0,0,0.75)",borderRadius:8,padding:isSmall?"0 3px":"1px 5px",fontFamily:"'DM Sans',sans-serif",fontSize:isSmall?7:9,fontWeight:700,color:cons?"#2e9d62":"#e53935"}}>{d.nTengo}/{d.nTotal}{d.sinAsignar>0?" ?":""}</div>}
        <div style={{background:"rgba(0,0,0,0.7)",padding:isSmall?"2px 3px":"3px 4px",textAlign:"center"}}>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:isSmall?8:9,color:"#aac756"}}>{d.number}</div>
          {(normVista(darkView)==="L"||normVista(darkView)==="XL")&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:normVista(darkView)==="XL"?13:11,color:"#eee",lineHeight:1.2,display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden",marginBottom:2}}>{d.name}</div>}
          {!isSmall&&d.tcgMarket&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:8,color:"#5c9cff"}}>{fmtUSD(d.tcgMarket)}</div>}
          <InsigniasPokemon set={d.setName||d.set} number={d.number} name={d.name} view={normVista(darkView)} tengo={poseidasPoke.get(d.cardId)}/>
        </div>
      </div>
    );
  }

  function renderDarkPriceModal(){
    if(!darkPriceModal) return null;
    const carta=catDeCarta(darkPriceModal);
    return(
      <div onClick={()=>setDarkPriceModal(null)} style={{position:"fixed",inset:0,zIndex:660,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
        {/* zIndex 660 (22-sep-2026, bug reportado): tiene que superar al
            modal de detalles (650) -- toggleDark() se llama DESDE adentro
            del modal de detalles (botón "marcar conseguida"), así que este
            modal se abre con el de detalles todavía montado atrás. Con 600
            quedaba oculto detrás de los 650 del detalle. */}
        <div onClick={e=>e.stopPropagation()} style={{position:"relative",width:"min(96vw,420px)",background:"#111",borderRadius:"16px 16px 0 0",padding:"22px 20px 40px"}}>
          <BotonCerrar onClick={()=>setDarkPriceModal(null)}/>
          <div style={{display:"flex",gap:10,alignItems:"center",marginBottom:16}}>
            {carta&&(carta.image||pidDeFila(carta))&&<FotoFB key={carta.id+"|"+(pidDeFila(carta)||"")} urls={urlsMiniDeFila(carta)} style={{width:44,borderRadius:6,flexShrink:0}}/>}
            <div>
              <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff"}}>{carta?.name}</div>
              <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#555"}}>#{carta?.number} · {etiquetaSet(carta?.setName,carta?.releaseDate)}</div>
            </div>
          </div>
          <input autoFocus type="number" step="0.01" value={darkPrecioInput} onChange={e=>setDarkPrecioInput(e.target.value)} placeholder="lo que pagué USD (0 si fue regalo)"
            style={{width:"100%",background:"#1a1a1a",border:"1px dashed #333",borderRadius:8,padding:"10px 12px",fontSize:18,fontFamily:"'Caveat',cursive",color:"#fff",outline:"none",boxSizing:"border-box",marginBottom:10}}/>
          <input value={darkNotaInput} onChange={e=>setDarkNotaInput(e.target.value)} placeholder="notas (opcional)"
            style={{width:"100%",background:"#1a1a1a",border:"1px dashed #333",borderRadius:8,padding:"8px 12px",fontSize:13,fontFamily:"'DM Sans',sans-serif",color:"#ccc",outline:"none",boxSizing:"border-box",marginBottom:20}}/>
          <button onClick={saveDarkModal} style={{width:"100%",background:"#2e7d52",border:"none",borderRadius:10,padding:"13px",fontFamily:"'Caveat',cursive",fontSize:18,color:"#fff",cursor:"pointer"}}>✓ marcar conseguida</button>
        </div>
      </div>
    );
  }

  // ── Revisión de cartas sin precio (3-oct-2026, a pedido de Cristopher) ──
  // Recorre las cartas sin precio (ordenadas por set y número), muestra los candidatos de a UNO con
  // su numeración, "No es" pasa al siguiente y "Sí es" guarda precio + designación (tcgOverride) y
  // la manda al Worker (pokecripto-overrides.json) para que el bot la use todos los días.
  // Cada búsqueda gasta una de las 100 consultas diarias de tcgpricelookup.com (compartidas con el
  // bot): se cuentan acá y se frena antes de agotarlas.
  const REV_CUPO_KEY="angst-pokecripto-tcgcalls-v1";
  const REV_CUPO_STOP=95;
  function leerCupoHoy(){ try{ const o=JSON.parse(localStorage.getItem(REV_CUPO_KEY)||"null"); return o&&o.d===hoy?o.n:0; }catch(e){ return 0; } }
  function sumarCupo(){ const n=leerCupoHoy()+1; try{ localStorage.setItem(REV_CUPO_KEY,JSON.stringify({d:hoy,n})); }catch(e){} setRevCupo(n); return n; }
  // ── Cartas "agotadas" (6-oct-2026, a pedido de Cristopher: "si no calzó en
  // ninguna de las 20 búsquedas, que sepa cuáles fueron para que en la
  // siguiente corrida salgan otros, y así hasta que salga") ──
  // Antes: al terminar las variantes de planBusquedas() sin match, la carta
  // se quedaba trabada en el tope de la cola (revCola[0]) -- había que
  // tocar "Saltar esta carta" a mano cada vez que se abría la revisión, y
  // si no, el próximo día se repetían las MISMAS 18-20 búsquedas ya
  // confirmadas sin resultado, gastando cuota en vano. Ahora, al agotar el
  // plan, la carta se marca acá (persistido, con la fecha y cuántas
  // variantes se probaron) y sale de la cola por REV_AGOTADA_DIAS -- no
  // hay variantes NUEVAS que probar con el generador actual, así que
  // "otros" es, en la práctica, otras CARTAS mientras tanto; pasado el
  // cooldown vuelve a aparecer y se reintenta el mismo plan por si
  // tcgpricelookup.com ya indexó la carta para entonces ("hasta que salga").
  const REV_AGOTADA_KEY="angst-pokecripto-agotadas-v1";
  const REV_AGOTADA_DIAS=7;
  function leerAgotadas(){ try{ return JSON.parse(localStorage.getItem(REV_AGOTADA_KEY)||"{}"); }catch(e){ return {}; } }
  const [agotadas,setAgotadas]=React.useState(leerAgotadas);
  // Auditoría 13-oct-2026: "agotadas" ahora viaja en el export (pokeAgotadas).
  // Tras restaurar desde Angst-data/.json (App.jsx dispara "angst:restaurado") se
  // relee de localStorage, y marcarAgotada parte de lo guardado -- no del state
  // en memoria -- para no pisar lo restaurado con una versión vieja.
  React.useEffect(()=>{
    const releer=()=>setAgotadas(leerAgotadas());
    window.addEventListener("angst:restaurado",releer);
    return ()=>window.removeEventListener("angst:restaurado",releer);
  },[]);
  // ── Avance y snapshots mensuales de las colecciones (issue #40; el historial lo hace un bot desde el issue #41) ──
  // El historial lo escribe el bot (update-pokecripto-colecciones.yml → pokecripto-colecciones-historial.json en Angst-data):
  // un snapshot por colección y mes. Acá solo se lee: al abrir el módulo se trae del repo y queda en localStorage como caché
  // (viaja en el export como pokeColeccionesHistorial). El avance de hoy se calcula una vez para menú, cabecera y sets.
  const HIST_COL_KEY="angst-pokecripto-colecciones-historial-v1";
  function leerHistColecciones(){ try{ const v=JSON.parse(localStorage.getItem(HIST_COL_KEY)||"[]"); return Array.isArray(v)?v:[]; }catch(e){ return []; } }
  const [histColecciones,setHistColecciones]=React.useState(leerHistColecciones);
  const [histColAbierto,setHistColAbierto]=React.useState(false);
  const [hojaImprimir,setHojaImprimir]=React.useState(false); // hoja con las opciones de impresión de placeholders
  // Válvula del lineamiento (4.5): si la pantalla principal recién abierta (sin carpeta, colección, filtros ni detalle) no cabe
  // en el área libre, aparece scroll y se avisa por consola; es un detector, no una solución.
  const colapsadoPoke=view==="coleccion"&&!carpetaView&&!autocolCarpeta&&!darkDetailId&&(chipCarpetas.size+chipEstado.size)===0;
  const [avisoAbierto,setAvisoAbierto]=React.useState(null); // "api" | "bot"
  useDesborde(mainRef,"Pokécripto",colapsadoPoke&&!filtrosAbiertos&&!avisoAbierto);
  React.useEffect(()=>{
    const releer=()=>setHistColecciones(leerHistColecciones());
    window.addEventListener("angst:restaurado",releer);
    return ()=>window.removeEventListener("angst:restaurado",releer);
  },[]);
  const avancesColecciones=React.useMemo(()=>{
    const porClave=new Map();
    for(const c of inv){ const k=carpetaDeInv(c)+"::"+c.cardId; if(!porClave.has(k)) porClave.set(k,c); }
    const porColeccion={};
    for(const nombre of ["Dark Collection",...COLECCIONES_ILUSTRADOR.map(d=>d.carpeta)]){
      const items=[];
      for(const d of darkCat){
        if(carpetaDeCat(d)!==nombre) continue;
        const m=porClave.get(nombre+"::"+d.cardId);
        items.push(m?{estado:m.estado,tcgMarket:m.tcgMarket??null}:{estado:"hunting",tcgMarket:null});
      }
      porColeccion[nombre]=resumenAvance(items,x=>x.estado!=="hunting");
    }
    return {porColeccion,total:sumarAvances(Object.values(porColeccion))};
  },[darkCat,inv]);
  React.useEffect(()=>{
    if(!esPoke) return;
    const auth=getPokecriptoAuth();
    if(!auth) return;
    fetch(`${POKECRIPTO_WORKER_URL}?path=pokecripto-colecciones-historial.json`,{headers:{"X-Angst-Auth":auth}})
      .then(r=>r.ok?r.json():null)
      .then(remoto=>{
        if(!Array.isArray(remoto)||!remoto.length) return;
        const txt=JSON.stringify(remoto);
        if(txt===JSON.stringify(leerHistColecciones())) return;
        try{ localStorage.setItem(HIST_COL_KEY,txt); }catch(e){}
        setHistColecciones(remoto); // dato del bot, no una edición local: no se marca para el guard del sync
      })
      .catch(()=>{});
  },[]);
  function marcarAgotada(cardId,intentos){
    const m={...leerAgotadas(),[cardId]:{fecha:hoy,intentos}};
    try{ localStorage.setItem(REV_AGOTADA_KEY,JSON.stringify(m)); }catch(e){}
    marcarEdicionLocal();
    setAgotadas(m);
  }
  function diasDesde(fecha){ return Math.floor((new Date(hoy)-new Date(fecha))/86400000); }
  const idsAgotadasRecientes=React.useMemo(()=>new Set(
    Object.entries(agotadas).filter(([,v])=>diasDesde(v.fecha)<REV_AGOTADA_DIAS).map(([id])=>id)
  ),[agotadas,hoy]);
  const revCola=React.useMemo(()=>revFocoId?inv.filter(c=>c.id===revFocoId):colaSinPrecio(inv,new Set([...revSaltadas,...idsAgotadasRecientes])),[inv,revSaltadas,idsAgotadasRecientes,revFocoId]);
  const revActual=revCola[0]||null;

  // Un solo diagnóstico (4-oct-2026, a pedido de Cristopher: "hay dos diagnósticos corriendo
  // simultáneos y es confuso"): el panel "🔍 diagnosticar" por carta que había antes (renderDiagPanel,
  // usarCandidato, aplicarDiagSiMatchea, cargarImagenesCandidatos) quedó OBSOLETO y se eliminó. Su botón
  // ahora abre este mismo flujo ("No es / Sí es") para esa carta, tenga o no precio.
  function abrirRevisionCarta(id){ setRevFocoId(id); setRevCartaId(null); setRevCupo(leerCupoHoy()); setRevAbierta(true); }
  function abrirRevisionCola(){ setRevFocoId(null); setRevCartaId(null); setRevCupo(leerCupoHoy()); setRevAbierta(true); }
  function cerrarRevision(){ setRevAbierta(false); setRevFocoId(null); setRevCartaId(null); }
  function revAplicar(cartaId,c,conOverride){
    const ov={name:c.name,number:c.number,setId:c.setId||null,setCode:c.setCode||null,tcgId:c.tcgId||null};
    // saveInventario con función: siempre sobre el inventario más reciente (no el de este render)
    saveInventario(prev=>(prev||[]).map(x=>x.id===cartaId?{...x,...(c.tcgId?{tcgId:c.tcgId}:{}),...(conOverride?{tcgOverride:ov}:{})}:x));
    return ov;
  }
  function guardarOverrideRemoto(cartaId,ov){
    const auth=getPokecriptoAuth();
    if(!auth){
      setRevFallidas(f=>[...f.filter(x=>x.id!==cartaId),{id:cartaId,ov}]);
      setRevAviso("Elegida solo en este dispositivo: conecta el bot de precios (botón de la pantalla principal) y usa «reintentar» para que la use cada día.");
      return;
    }
    // En fila: cada guardado lee el archivo, agrega su entrada y lo escribe; dos a la vez se pisarían.
    revCadena.current=revCadena.current.then(async()=>{
      try{
        const g=await fetch(`${POKECRIPTO_WORKER_URL}?path=pokecripto-overrides.json`,{headers:{"X-Angst-Auth":auth}});
        if(!g.ok&&g.status!==404) throw new Error("lectura HTTP "+g.status);
        const remoto=g.ok?await g.json():{};
        const p=await fetch(POKECRIPTO_WORKER_URL,{method:"POST",headers:{"X-Angst-Auth":auth,"Content-Type":"application/json"},body:JSON.stringify({path:"pokecripto-overrides.json",payload:mergeOverrides(remoto,cartaId,ov)})});
        if(!p.ok) throw new Error("escritura HTTP "+p.status);
        setRevFallidas(f=>f.filter(x=>x.id!==cartaId));
      }catch(e){
        setRevFallidas(f=>[...f.filter(x=>x.id!==cartaId),{id:cartaId,ov}]);
        setRevAviso(`No llegó al bot (${e.message}). Queda en este dispositivo; usa «reintentar».`);
      }
    });
  }
  async function revCargarCarta(carta){
    setRevAviso(null);
    const tok=++revTok.current, cid=carta.id;
    if(!apiKey){ setRevDatos({cartaId:cid,estado:"error",cands:[],pos:0,planIdx:1,msg:"Falta la API key de TCG Price Lookup (la misma que usa el bot).",total:null}); return; }
    if(leerCupoHoy()>=REV_CUPO_STOP){ setRevDatos({cartaId:cid,estado:"sincupo",cands:[],pos:0,planIdx:1,msg:null,total:null}); return; }
    setRevDatos({cartaId:cid,estado:"cargando",cands:[],pos:0,planIdx:1,msg:null,total:null});
    // total del set (para comparar la numeración 116/084): pokemontcg.io, gratis, tolerante a fallos
    const totalP=carta.cardId?fetchPoke(`${POKE_BASE}/cards/${carta.cardId}?select=set`).then(d=>d?.data?.set?.printedTotal||null).catch(()=>null):Promise.resolve(null);
    const plan=planBusquedas(carta);
    sumarCupo();
    const r=await fetchTCGCandidatos(plan[0].q,apiKey);
    const total=await totalP;
    if(tok!==revTok.current) return; // el usuario ya pasó a otra carta
    if(r.error){ setRevDatos({cartaId:cid,estado:"error",cands:[],pos:0,planIdx:1,msg:`No se pudo buscar (${r.error}).`,total}); return; }
    const cands=rankCandidatos(carta,r.candidatos);
    const auto=matchAutomatico(carta,cands,total);
    if(auto&&!revFocoId){ // en modo carta puntual no se aplica solo: se muestran las opciones para elegir
      // calza sola (número + set + total + nombre compatible). SÍ se guarda la designación: estas cartas
      // están sin precio justamente porque el bot no las encontró, así que sin override seguirían así.
      const ov=revAplicar(carta.id,auto,true);
      guardarOverrideRemoto(carta.id,ov);
      setRevCont(k=>({...k,solas:k.solas+1}));
      return; // sale de la cola y el efecto carga la siguiente
    }
    setRevDatos({cartaId:cid,estado:cands.length?"listo":"agotado",cands,pos:0,planIdx:1,msg:cands.length?null:`«${plan[0].q}» no devolvió opciones.`,total});
  }
  async function revOtraVariante(carta){
    if(revDatos.cartaId!==carta.id) return;
    const tok=++revTok.current, cid=carta.id;
    const plan=planBusquedas(carta), idx=revDatos.planIdx;
    if(idx>=plan.length&&revFocoId){ setRevAviso(`Ya probaste las ${idx} variantes de esta carta.`); return; }
    if(idx>=plan.length){
      marcarAgotada(cid,idx);
      setRevAviso(`Probadas las ${idx} variantes sin match — no la vuelve a mostrar por ${REV_AGOTADA_DIAS} días (vas a seguir con otras cartas mientras tanto).`);
      return;
    }
    if(leerCupoHoy()>=REV_CUPO_STOP){ setRevDatos(d=>({...d,estado:"sincupo"})); return; }
    const previas=revDatos.cands;
    setRevDatos(d=>({...d,estado:"cargando"}));
    sumarCupo();
    const r=await fetchTCGCandidatos(plan[idx].q,apiKey);
    if(tok!==revTok.current) return;
    if(r.error){ setRevDatos(d=>({...d,estado:"agotado",planIdx:idx+1,msg:`«${plan[idx].q}»: ${r.error}`})); return; }
    const m=mezclarCandidatos(carta,previas,r.candidatos);
    setRevDatos(d=>({...d,estado:m.agregados.length?"listo":"agotado",cands:m.todos,pos:previas.length,planIdx:idx+1,msg:m.agregados.length?null:`«${plan[idx].q}» no trajo opciones nuevas.`}));
  }
  function revSiEs(carta,c){
    if(c.market==null||revDatos.cartaId!==carta.id) return; // nunca asignar candidatos de otra carta
    const ov=revAplicar(carta.id,c,true);
    setRevCont(k=>({...k,elegidas:k.elegidas+1}));
    guardarOverrideRemoto(carta.id,ov);
    if(revFocoId) cerrarRevision(); // carta puntual: listo, se vuelve a la pantalla de donde se vino
  }
  React.useEffect(()=>{
    if(!revAbierta) return;
    if(!revActual){ if(revCartaId!==null) setRevCartaId(null); return; }
    if(revActual.id===revCartaId) return;
    setRevCartaId(revActual.id);
    revCargarCarta(revActual);
  },[revAbierta,revActual&&revActual.id]);
  // Búsqueda de foto por API SOLO cuando el usuario la pide (botón en el hueco de la foto): sin key,
  // pokemontcg.io corta con 429 y antes eso se tragaba en silencio y quedaba "sin foto" para siempre.
  async function revBuscarFoto(c){
    const k=claveCandidato(c);
    setRevImgs(m=>({...m,[k]:{buscando:true}}));
    const num=String(c.number||"").split("/")[0];
    const intentos=[`name:"${c.name}" number:${num}${c.setCode?` set.ptcgoCode:${c.setCode}`:""}`,`name:"${c.name}" number:${num}`];
    let res={url:null,error:null};
    for(const q of intentos){
      try{ const d=await fetchPoke(`${POKE_BASE}/cards?q=${encodeURIComponent(q)}&pageSize=1&select=images`); const u=d?.data?.[0]?.images?.small; if(u){ res={url:u,error:null}; break; } }
      catch(e){ res={url:null,error:e.message}; }
    }
    setRevImgs(m=>({...m,[k]:res}));
  }

  function renderRevisionModal(){
    if(!revAbierta) return null;
    const carta=revActual, F="'DM Sans',sans-serif";
    // Los candidatos solo valen si pertenecen a la carta que se muestra: entre que la cola pasa a la
    // siguiente y se cargan sus opciones, se muestra "buscando" (nunca las de la carta anterior).
    const d=(carta&&revDatos.cartaId===carta.id)?revDatos:{cartaId:null,estado:"cargando",cands:[],pos:0,planIdx:1,msg:null,total:null};
    const btn=(bg,fg,extra)=>({fontFamily:F,fontSize:14,fontWeight:700,border:"none",borderRadius:12,padding:"12px 14px",background:bg,color:fg,cursor:"pointer",...(extra||{})});
    const c=d.estado==="listo"?d.cands[d.pos]:null;
    const sinMas=d.estado==="agotado"||(d.estado==="listo"&&!c);
    const plan=carta?planBusquedas(carta):[];
    const proxima=plan[d.planIdx];
    const chip=(ok,txt)=><span style={{fontFamily:F,fontSize:11,fontWeight:700,padding:"3px 8px",borderRadius:10,background:ok?"#1f3d2b":"#4a2323",color:ok?"#8fe0a8":"#ff9b9b"}}>{ok?"✓":"✗"} {txt}</span>;
    const numOk=!!(c&&carta&&normNum(c.number)===normNum(carta.number));
    const setComo=c&&carta?mismoSet(carta,c):null;                 // "codigo" | "nombre" | null
    const setOk=c&&carta&&(carta.setCode||carta.set)&&(c.setId||c.setCode||c.setName)?!!setComo:null;
    const totCand=c&&String(c.number||"").includes("/")?parseInt(String(c.number).split("/")[1],10):null;
    const totOk=totCand&&d.total?totCand===parseInt(d.total,10):null;
    const imgApi=c?revImgs[claveCandidato(c)]:null;
    const urlsCand=c?[...(imgApi?.url?[imgApi.url]:[]),...urlsFoto({image:c.image,setId:c.setId,setCode:c.setCode,number:c.number})]:[];
    return(
      <div onClick={cerrarRevision} style={{position:"fixed",inset:0,zIndex:720,background:"rgba(0,0,0,0.85)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
        <div onClick={e=>e.stopPropagation()} style={{width:"min(96vw,460px)",background:"#111",color:"#fff",borderRadius:"16px 16px 0 0",padding:"16px 16px 28px",maxHeight:"92vh",overflowY:"auto",boxSizing:"border-box",fontFamily:F}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
            <div style={{fontSize:15,fontWeight:700}}>{revFocoId?"🔍 Revisar precio de esta carta":`🧭 Cartas sin precio · quedan ${revCola.length}`}</div>
            <button onClick={cerrarRevision} style={{background:"transparent",border:"none",color:"#999",fontSize:18,cursor:"pointer"}}>✕</button>
          </div>
          <div style={{fontSize:11,color:"#888",marginBottom:12}}>consultas de hoy ≈ {revCupo}/100 · {revCont.elegidas} elegidas · {revCont.solas} calzaron solas{idsAgotadasRecientes.size>0?` · ${idsAgotadasRecientes.size} en pausa (sin match, reintenta en unos días)`:""}</div>
          {!carta?(
            <div style={{fontSize:14,color:"#8fe0a8",padding:"20px 0"}}>No quedan cartas sin precio en la cola 🎉</div>
          ):(<>
            <div style={{display:"flex",gap:10,alignItems:"center",background:"#1a1a1a",borderRadius:12,padding:10,marginBottom:12}}>
              <FotoFB key={"t"+carta.id} urls={pidDeFila(carta)?urlsMiniDeFila(carta):urlsFoto({image:carta.image,cardId:carta.cardId})} style={{width:56,borderRadius:4,flexShrink:0}} vacio={<div style={{width:56,height:78,borderRadius:4,background:"#333",flexShrink:0}}/>}/>
              <div style={{minWidth:0}}>
                <div style={{fontSize:11,color:"#888"}}>TU CARTA</div>
                <div style={{fontSize:15,fontWeight:700}}>{carta.name}</div>
                <div style={{fontSize:13}}>#{carta.number}{d.total?`/${d.total}`:""} · {etiquetaSet(carta.set)}</div>
                <div style={{fontSize:11,color:"#888"}}>código de set: {carta.setCode||"—"}</div>
                {carta.tcgMarket!=null&&<div style={{fontSize:12,color:"#5c9cff",marginTop:2}}>precio actual: {fmtUSD(carta.tcgMarket)}</div>}
              </div>
            </div>
            {d.estado==="cargando"&&<div style={{fontSize:13,color:"#aaa",padding:"16px 0"}}>buscando opciones…</div>}
            {d.estado==="sincupo"&&<div style={{fontSize:13,color:"#ffcf70",padding:"12px 0"}}>Llegaste al límite seguro de consultas de hoy (≈{revCupo}/100). Sigue mañana: el bot comparte ese cupo.</div>}
            {d.estado==="error"&&(<div style={{padding:"8px 0"}}>
              <div style={{fontSize:13,color:"#ff9b9b",marginBottom:8}}>{d.msg}</div>
              <button onClick={()=>revCargarCarta(carta)} style={btn("#333","#fff",{marginRight:8})}>reintentar</button>
            </div>)}
            {c&&(<>
              <div style={{background:"#1a1a1a",borderRadius:12,padding:10}}>
                <div style={{fontSize:11,color:"#888",marginBottom:6}}>OPCIÓN {d.pos+1} DE {d.cands.length}</div>
                <div style={{display:"flex",gap:10}}>
                  <FotoFB key={"c"+urlsCand.join("|")} urls={urlsCand} style={{width:84,borderRadius:4,flexShrink:0}}
                    vacio={<div style={{width:84,height:118,borderRadius:4,background:"#333",flexShrink:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:6,fontSize:10,color:"#999",textAlign:"center",padding:4,boxSizing:"border-box"}}>
                      {imgApi?.buscando?"buscando…":<>
                        <span>{imgApi&&imgApi.url===null?(imgApi.error?"falló: "+imgApi.error:"sin foto"):"sin foto"}</span>
                        <button onClick={()=>revBuscarFoto(c)} style={{background:"#333",border:"1px solid #555",borderRadius:6,color:"#ddd",fontSize:10,padding:"4px 6px",cursor:"pointer"}}>🔎 buscar foto</button>
                      </>}
                    </div>}/>
                  <div style={{minWidth:0}}>
                    <div style={{fontSize:15,fontWeight:700}}>{c.name}</div>
                    <div style={{fontSize:22,fontWeight:800,margin:"2px 0"}}>#{c.number}</div>
                    <div style={{fontSize:12,color:"#bbb"}}>{c.setName||"set sin nombre"}</div>
                    <div style={{fontSize:11,color:"#888"}}>{c.setId||c.setCode||"sin código de set"}</div>
                    <div style={{fontSize:14,fontWeight:700,marginTop:4,color:c.market!=null?"#8fe0a8":"#999"}}>{c.market!=null?fmtUSD(c.market):"sin precio NM/LP"}</div>
                    {c.market!=null&&carta.tcgMarket!=null&&Math.abs(c.market-carta.tcgMarket)<0.005&&<div style={{fontSize:10,color:"#5c9cff",marginTop:2}}>= el precio que tiene hoy tu carta</div>}
                    {c.market==null&&<div style={{fontSize:10,color:"#888",marginTop:2}}>{c.preciosDisponibles&&c.preciosDisponibles.length?`la API trae: ${c.preciosDisponibles.join(", ")}`:"la API no trae ningún precio para esta opción"}</div>}
                  </div>
                </div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:8}}>
                  {chip(numOk,"número")}{setOk!==null&&chip(setOk,setComo==="nombre"?"set (mismo nombre)":"set")}{totOk!==null&&chip(totOk,`total ${totCand} vs ${d.total}`)}
                </div>
              </div>
              <div style={{display:"flex",gap:10,marginTop:12}}>
                <button onClick={()=>setRevDatos(x=>({...x,pos:x.pos+1}))} style={btn("#333","#fff",{flex:1})}>No es</button>
                <button disabled={c.market==null} onClick={()=>revSiEs(carta,c)} style={btn("#aac756","#111",{flex:1,opacity:c.market==null?0.35:1})}>{c.market==null?"Sin precio":"Sí es"}</button>
              </div>
            </>)}
            {sinMas&&(<div style={{padding:"8px 0"}}>
              <div style={{fontSize:13,color:"#ddd",marginBottom:8}}>{d.msg||`Ya viste las ${d.cands.length} opciones.`}</div>
              {proxima&&<button onClick={()=>revOtraVariante(carta)} style={btn("#aac756","#111",{width:"100%",marginBottom:8})}>Probar otra variante: «{proxima.q}»</button>}
              {!proxima&&<div style={{fontSize:12,color:"#888",marginBottom:8}}>No quedan más variantes del nombre por probar.</div>}
            </div>)}
            {d.estado!=="cargando"&&<button onClick={()=>{ if(revFocoId) cerrarRevision(); else setRevSaltadas(s=>[...s,carta.id]); }} style={btn("transparent","#bbb",{width:"100%",marginTop:8,border:"1px solid #333"})}>{revFocoId?"Cerrar sin cambios":"Saltar esta carta"}</button>}
          </>)}
          {revAviso&&<div style={{fontSize:12,color:"#ffcf70",marginTop:10}}>{revAviso}</div>}
          {revFallidas.length>0&&<button onClick={()=>revFallidas.forEach(x=>guardarOverrideRemoto(x.id,x.ov))} style={btn("#333","#fff",{marginTop:8,fontSize:12,padding:"8px 12px"})}>↻ reintentar {revFallidas.length} elección(es) pendientes de enviar al bot</button>}
        </div>
      </div>
    );
  }

  // ── DETALLE ÚNICO DE CARTA (nov-2026, pedido de Cristopher: unificar los detalles) ──
  // Una sola hoja oscura para TODA carta, venga de una colección, de una carpeta, de Price Watch o del historial de
  // snapshots. `darkDetailId` guarda una referencia: un cardId (colección / historial viejo) o "inv:<id>" (fila de
  // inventario: carpeta, Price Watch). Mismo cierre (×), mismas flechas (laterales, junto a la ilustración), mismo orden
  // y mismos bloques en las tres; solo cambian los datos propios y las acciones según el contexto.
  // ── Variantes en la ficha (unificación 8-dic-2026) ──────────────────────────────────────────────────────────────────────────────
  // El precio, las métricas y el gráfico dependen de la variante elegida, así que se calculan ANTES de dibujar la ficha (hooks a nivel de pantalla).
  // Cada variante que tengo es su propio ejemplar (lib/variantes-filas.mjs) y se pueden tener varias de la misma carta.
  const rVar=esPoke&&darkDetailId?resolverDetalle(darkDetailId):null;
  const vsPoke=useVariantesPokemon(rVar?.detalle?.setName||rVar?.detalle?.set,rVar?.detalle?.number,rVar?.detalle?.name,!!rVar&&!String(darkDetailId).startsWith("misc-"));
  const filaBasePoke=rVar?(rVar.row||(rVar.detalle.id?inv.find(c=>c.id===rVar.detalle.id)||null:null)):null;   // en una colección: la fila de inventario ligada a la entrada del catálogo
  const filasPoke=filaBasePoke?hermanasDe(inv,filaBasePoke):[];
  const claveSelPoke=(()=>{
    if(!rVar||!Array.isArray(vsPoke)||!vsPoke.length) return null;
    if(selVar&&selVar.id===darkDetailId&&vsPoke.some(v=>v.key===selVar.key)) return selVar.key;
    return claveInicial(vsPoke,filasPoke,filaBasePoke,(varianteBase(vsPoke)||{}).key);
  })();
  const vSelPoke=claveSelPoke?vsPoke.find(v=>v.key===claveSelPoke)||null:null;
  const filaSelPoke=vSelPoke?filaDeVariante(filasPoke,vSelPoke.key):null;
  const elegirVarPoke=v=>setSelVar({id:darkDetailId,key:v.key});
  const marcarVarPoke=(v,acc,costo)=>{ if(filaBasePoke) marcarVariante(filaBasePoke,v,acc,costo); };
  React.useEffect(()=>{
    setPoolHmPoke(null);
    if(!vSelPoke||!vSelPoke.grupoId||!CAT_JUEGO.pokemon) return undefined;
    let vivo=true;
    fetchDataJson(rutaHist(CAT_JUEGO.pokemon,vSelPoke.grupoId)).then(sh=>{ if(vivo) setPoolHmPoke(histMesDeShard(sh,vSelPoke.key)); }).catch(()=>{});
    return ()=>{ vivo=false; };
  },[vSelPoke?vSelPoke.key:null,vSelPoke?vSelPoke.grupoId:null]);   // eslint-disable-line
  // 🏅 cartas de la colección abierta que tienen alguna variante de sello (liga, prerelease, campeonato…)
  const cartasAutocol=React.useMemo(()=>esPoke&&autocolCarpeta?darkCat.filter(d=>carpetaDeCat(d)===autocolCarpeta):[],[darkCat,autocolCarpeta,esPoke]);
  const {ids:selloIds,mapa:variantesMapa}=useSellosPokemon(cartasAutocol,esPoke&&!!autocolCarpeta);
  // variantes que tengo por carta (para rellenar las insignias de las tarjetas)
  const poseidasPoke=React.useMemo(()=>{
    const m=new Map();
    for(const x of inv){ if(!esFilaVariante(x)||!filaTiene(x)) continue; const k=cardIdRaiz(x); if(!m.has(k)) m.set(k,new Set()); m.get(k).add(x.tcgcsvKey); }
    return m;
  },[inv]);

  React.useEffect(()=>{
    const p=miscPorId.get(darkDetailId); if(!p||p.histMes!==undefined) return;
    historialDePrint(p).then(h=>setMisc(m=>({entradas:m.entradas.map(d=>d.cardId===p.cardId?{...d,histMes:h}:d)})));
  },[darkDetailId]);   // eslint-disable-line
  function resolverDetalle(ref){
    if(!ref) return null;
    if(typeof ref==="string"&&ref.startsWith("inv:")){
      const row=inv.find(c=>c.id===ref.slice(4));
      if(!row) return null;
      return {detalle:{...row,setName:row.set},ctx:row.carpeta==="Price Watch"?"watch":"carpeta",catalogEntry:null,row};
    }
    const catalogEntry=catDeCarta(ref);
    const invPlano=!catalogEntry?inv.find(c=>c.cardId===ref&&c.carpeta!=="Price Watch"):null;
    if(!catalogEntry&&!invPlano) return null;
    const detalle=catalogEntry?mergeDarkWithInv(catalogEntry):{...invPlano,setName:invPlano.set,precioUSD:invPlano.costoUSD};
    return {detalle,ctx:"coleccion",catalogEntry,row:invPlano||null};
  }
  // Líneas de datos propios de una carta según su contexto (las usa el detalle y la franja del fullscreen).
  function extrasDeCarta(r){
    const d=r.detalle, objetivo=d.precioObjetivo>0?d.precioObjetivo:null;
    if(r.ctx==="watch") return objetivo?[{t:`🎯 ${fmtUSD(objetivo)}`,color:(d.tcgMarket!=null&&d.tcgMarket<=objetivo)?"#4caf80":"#ccc"}]:[];
    if(r.ctx==="carpeta") return [d.condicion?{t:d.condicion}:null,(d.cantidad||1)>1?{t:`×${d.cantidad}`}:null].filter(Boolean);
    const cons=r.catalogEntry?getEstadoDark(d)==="conseguida":true;
    return [{t:cons?"conseguida":"falta",color:cons?"#4caf80":"#999"}];
  }
  // Fullscreen de la ilustración: × arriba a la derecha, flechas grandes laterales y, bajo la carta, los mismos datos
  // en todos los contextos. `zoomExtra` suma una línea propia de quien lo abre (p. ej. el cambio de precio del historial).
  function renderZoom(){
    if(!zoomImage) return null;
    const ref=darkDetailId||zoomCardId;
    const r=resolverDetalle(ref);
    const lista=darkDetailId?darkDetailList:zoomList;
    const nav=lista.length>1;
    const idx=lista.indexOf(ref);
    const cerrar=()=>{setZoomImage(null);setZoomExtra(null);};
    const flecha=(lado,delta,txt)=>(
      <button onClick={e=>{e.stopPropagation();irAZoomOSea(delta);}}
        style={{position:"fixed",[lado]:6,top:"42%",transform:"translateY(-50%)",background:"rgba(255,255,255,0.12)",border:"none",borderRadius:16,width:64,height:110,color:"#fff",fontSize:30,cursor:"pointer",zIndex:2}}>{txt}</button>
    );
    const d=r?.detalle;
    const extras=r?extrasDeCarta(r):[];
    const extraLinea=zoomExtra?.[ref];
    return(
      <div onClick={cerrar} style={{position:"fixed",inset:0,zIndex:800,background:"rgba(0,0,0,0.92)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"12px 0",boxSizing:"border-box"}}>
        <button onClick={e=>{e.stopPropagation();cerrar();}} title="cerrar"
          style={{position:"fixed",top:12,right:14,background:"rgba(255,255,255,0.12)",border:"none",borderRadius:99,width:36,height:36,color:"#fff",fontSize:18,cursor:"pointer",zIndex:2}}>×</button>
        {nav&&idx>=0&&<div style={{position:"fixed",top:20,left:0,right:0,textAlign:"center",fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"rgba(255,255,255,0.4)",pointerEvents:"none"}}>{idx+1} / {lista.length}</div>}
        <img src={zoomImage} style={{maxWidth:"90vw",maxHeight:r?"70vh":"90vh",borderRadius:12,boxShadow:"0 8px 40px rgba(0,0,0,0.5)"}}/>
        {d&&<div onClick={e=>e.stopPropagation()} style={{marginTop:12,textAlign:"center",maxWidth:"86vw"}}>
          <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff",lineHeight:1.15}}>{d.name}</div>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#999",marginTop:2}}>#{d.number} · {etiquetaSet(d.setName||d.set,d.releaseDate)} · {d.carpeta||(r.catalogEntry?carpetaDeCat(r.catalogEntry):"")}</div>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,marginTop:5,display:"flex",gap:8,justifyContent:"center",flexWrap:"wrap"}}>
            <span style={{color:d.tcgMarket?"#5c9cff":"rgba(255,255,255,0.35)",fontWeight:700}}>{d.tcgMarket?fmtUSD(d.tcgMarket):"sin precio"}</span>
            {extras.map((e,i)=><span key={i} style={{color:e.color||"#ccc"}}>{e.t}</span>)}
          </div>
          {extraLinea&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#aaa",marginTop:4}}>{extraLinea}</div>}
        </div>}
        {nav&&flecha("left",-1,"‹")}
        {nav&&flecha("right",1,"›")}
      </div>
    );
  }
  function renderDetalleCarta(){
    if(!darkDetailId) return null;
    const r=resolverDetalle(darkDetailId);
    if(!r) return null;
    const {detalle,ctx,catalogEntry}=r;
    const esWatch=ctx==="watch", esCarpeta=ctx==="carpeta";
    // Variante elegida en la franja (Pokémon): decide precio, métricas, gráfico y a qué ejemplar apuntan las acciones. Sin variante elegida
    // (la carta de siempre, sin variante asignada) la ficha se ve tal cual hasta hoy.
    const conVar=esPoke&&!!vSelPoke;
    const carta=String(detalle.cardId).startsWith("misc-")?null:ctx==="coleccion"
      ?(conVar?(filaSelPoke&&filaTiene(filaSelPoke)?filaSelPoke:null):(esPoke&&filaBasePoke&&filaTiene(filaBasePoke)?filaBasePoke:null))
      :(conVar?(filaSelPoke||null):r.row);                   // fila de inventario editable (colección / carpeta / Price Watch)
    const dd=conVar?(filaSelPoke||{}):detalle;               // datos propios (costo, cantidad, notas…) de lo que se está viendo
    const mkt=conVar?(filaSelPoke&&filaSelPoke.tcgMarket!=null?filaSelPoke.tcgMarket:vSelPoke.market):detalle.tcgMarket;
    const lowV=conVar?(filaSelPoke&&filaSelPoke.tcgLow!=null?filaSelPoke.tcgLow:vSelPoke.low):detalle.tcgLow;
    const highV=conVar?(filaSelPoke&&filaSelPoke.tcgHigh!=null?filaSelPoke.tcgHigh:vSelPoke.high):detalle.tcgHigh;
    const filaGraf=conVar?filaSelPoke:(ctx==="coleccion"?null:r.row);   // fila a la que pertenece el historial que se ve (para borrar snapshots)
    // Historial de la variante elegida: el de su fila (si la tengo) y SIEMPRE el del pool (media, mín y máx por mes), como en Yu-Gi-Oh!/Digimon.
    // Si no la tengo y no hay fila, el precio del catálogo cierra la línea en «hoy».
    const hist=conVar
      ?historialConMensual({priceHistory:filaSelPoke?(filaSelPoke.priceHistory||[]):(vSelPoke.market!=null?[{date:hoy,market:vSelPoke.market,low:vSelPoke.low??null,high:vSelPoke.high??null,src:"cat"}]:[]),histMes:mezclarHistMes(poolHmPoke,filaSelPoke&&filaSelPoke.histMes)})
      :historialConMensual(detalle); // + meses anteriores (histMes, de tcgcsv) si la fila los tiene
    const cons=ctx==="coleccion"?(catalogEntry?getEstadoDark(detalle)==="conseguida":true):detalle.estado!=="hunting";
    const consV=conVar?!!filaSelPoke&&filaTiene(filaSelPoke):cons;      // ¿tengo ESTA variante?
    const nTengoPoke=conVar?vsPoke.filter(v=>{const fl=filaDeVariante(filasPoke,v.key);return !!fl&&filaTiene(fl);}).length:0;
    const {ath,athDate,atl,atlDate,vol,volLabel}=computeHistMetrics(hist,darkDetailRange);
    const idx=darkDetailList.indexOf(darkDetailId), nav=darkDetailList.length>1;
    const cerrar=()=>{setDarkDetailId(null);setDarkDetailRange("todo");setEditMode(false);};
    const est=ctx==="coleccion"?(cons?{label:esPoke&&Array.isArray(vsPoke)&&vsPoke.length>1&&nTengoPoke>0?`conseguida · ${nTengoPoke}/${vsPoke.length} variantes`:"conseguida",bg:"rgba(76,175,128,0.16)",color:"#4caf80"}:{label:"falta",bg:"#222",color:"#888"}):(ESTADOS[detalle.estado]||ESTADOS.sin_publicar);
    const colLabel=detalle.carpeta||(catalogEntry?carpetaDeCat(catalogEntry):"");
    const dias=carta?.fechaCompra?Math.round((new Date(hoy+"T12:00:00")-new Date(carta.fechaCompra+"T12:00:00"))/86400000):null;
    const objetivo=carta?.precioObjetivo>0?carta.precioObjetivo:null;
    const objAlcanzado=!!(objetivo&&detalle.tcgMarket!=null&&detalle.tcgMarket<=objetivo);
    const f={fontFamily:"'DM Sans',sans-serif"};
    const lbl={...f,fontSize:8,color:"rgba(255,255,255,0.35)",letterSpacing:1,textTransform:"uppercase"};
    const lblForm={...f,fontSize:10,color:"#777",marginBottom:5};
    const inputSt={width:"100%",border:"1px dashed #444",borderRadius:6,padding:"6px 8px",fontSize:14,fontFamily:"'DM Sans',sans-serif",outline:"none",boxSizing:"border-box",color:"#fff",background:"#111"};
    const chipSt=act=>({fontFamily:"'DM Sans',sans-serif",fontSize:11,padding:"4px 10px",borderRadius:8,border:"1px dashed "+(act?"#fff":"#444"),background:act?"#fff":"transparent",color:act?"#111":"#999",cursor:"pointer"});
    const btnAcc=(bg,color,extra)=>({flex:1,minWidth:0,background:bg,border:bg==="transparent"?"1px dashed #444":"none",borderRadius:10,padding:"10px 6px",...f,fontSize:12,color:color||"#fff",cursor:"pointer",whiteSpace:"nowrap",...extra});
    // datos propios en una sola línea bajo el precio
    const datosLinea=[];
    if(!conVar&&detalle.varianteEtiqueta) datosLinea.push(detalle.varianteEtiqueta);
    if(esCarpeta){ if(dd.condicion) datosLinea.push(dd.condicion); if((dd.cantidad||1)>1&&dd.id) datosLinea.push(`×${dd.cantidad}`); if(dias!=null) datosLinea.push(`${dias}d`); }
    else if(esWatch){ if(dd.condicion) datosLinea.push(dd.condicion); }
    else if(consV&&catalogEntry){ if(dd.condicion) datosLinea.push(dd.condicion); if((dd.cantidad||1)>1&&dd.id) datosLinea.push(`×${dd.cantidad}`); }
    const pagado=conVar?(filaSelPoke?filaSelPoke.costoUSD:0):(detalle.precioUSD||detalle.costoUSD);
    const avisoH=dd.id?avisoHistorial(dd,hoy):null;
    const flechaLado=(delta,txt)=>(
      <button onClick={e=>{e.stopPropagation();irADetalle(delta);}} title={delta<0?"anterior":"siguiente"}
        style={{flex:"none",width:30,height:alturaFicha(juego),background:"rgba(255,255,255,0.09)",border:"none",borderRadius:12,color:"#fff",fontSize:26,cursor:"pointer"}}>{txt}</button>
    );
    const metricas=[
      {label:"ATH",val:ath,date:athDate,color:"#4caf80"},
      {label:"ATL",val:atl,date:atlDate,color:"#e57373"},
      {label:`σ ${volLabel||""}`,val:vol?`${vol}%`:null,date:null,color:"#999"},
    ];
    return(<>
      <div style={{position:"absolute",inset:0,zIndex:650,background:"#111",display:"flex",flexDirection:"column"}}>
        <div style={{width:"100%",maxWidth:"var(--ancho-modulo,600px)",margin:"0 auto",flex:1,minHeight:0,display:"flex",flexDirection:"column"}}>
          {/* barra superior FIJA: volver, contador y cierre siempre visibles */}
          <div style={{flex:"none",display:"grid",gridTemplateColumns:"1fr auto 1fr",alignItems:"center",padding:"10px 16px",borderBottom:"1px solid #1f1f1f"}}>
            <button onClick={cerrar} style={{justifySelf:"start",background:"transparent",border:"none",color:"#888",...f,fontSize:12,cursor:"pointer",padding:0}}>← volver</button>
            <div style={{...f,fontSize:10,color:"rgba(255,255,255,0.35)"}}>{nav&&idx>=0?`${idx+1} / ${darkDetailList.length}`:""}</div>
            <button onClick={cerrar} title="cerrar" style={{justifySelf:"end",background:"transparent",border:"none",color:"#999",fontSize:24,cursor:"pointer",padding:0,lineHeight:1}}>×</button>
          </div>
          {/* cuerpo compacto: todo en una pantalla; la válvula de scroll solo aparece en pantallas muy bajas */}
          <div style={{flex:1,minHeight:0,overflowY:"auto",padding:"10px 16px 12px",boxSizing:"border-box",display:"flex",flexDirection:"column",gap:8}}>
            {/* ilustración con flechas grandes a los lados + datos y precio al costado */}
            <div style={{display:"flex",gap:8,alignItems:"stretch"}}>
              <div style={{display:"flex",gap:4,flex:"none"}}>
                {nav&&flechaLado(-1,"‹")}
                {(()=>{
                  // Pokémon: la ilustración es la foto del PRODUCTO de la variante elegida (cae a la de set+número si falla); si no hay variante, la de siempre
                  const pidSel=esPoke&&vSelPoke&&vSelPoke.pid?vSelPoke.pid:null;
                  const resp=[detalle.imageHd,detalle.image].filter(Boolean);
                  if(!pidSel&&!resp.length) return null;
                  const urlsF=urlsFotoProducto(pidSel,{orden:"ficha",respaldo:resp});
                  const zoomF=pidSel?urlsFotoProducto(pidSel,{orden:"hd",respaldo:resp})[0]:resp[0];
                  const etq=pidSel&&comparteFoto(vsPoke,vSelPoke)?(vSelPoke.etiqueta||vSelPoke.sub||""):"";   // Normal y Reverse: mismo producto, misma foto
                  return(<div style={{position:"relative",flex:"none"}}>
                    <FotoFB key={urlsF.join("|")} urls={urlsF} alt={detalle.name}
                      style={{width:126,height:alturaFicha(juego),objectFit:"contain",borderRadius:8,cursor:"pointer",filter:cons||String(detalle.cardId).startsWith("misc-")?"none":"grayscale(1) brightness(0.65)",background:"#000",display:"block"}}
                      {...bindLongPress(zoomF)}
                      onClick={()=>{setZoomImage(zoomF);setZoomExtra(null);}}/>
                    {etq&&<div title="TCGplayer usa la misma foto para estas variantes" style={{position:"absolute",left:4,right:4,bottom:6,textAlign:"center",pointerEvents:"none",...f,fontSize:9,fontWeight:700,color:"#fff",background:"rgba(0,0,0,0.72)",borderRadius:99,padding:"2px 6px",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>✨ {etq}</div>}
                  </div>);
                })()}
                {nav&&flechaLado(1,"›")}
              </div>
              <div style={{flex:1,minWidth:0,display:"flex",flexDirection:"column",gap:3}}>
                <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff",lineHeight:1.1,display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{detalle.name}</div>
                <div style={{...f,fontSize:10,color:"#777",lineHeight:1.3}}>#{detalle.number} · {etiquetaSet(detalle.setName||detalle.set,detalle.releaseDate)}{colLabel?` · ${colLabel}`:""}</div>
                <div><span style={{...f,fontSize:9,background:est.bg,color:est.color,borderRadius:20,padding:"2px 9px",fontWeight:600}}>{est.label}</span></div>
                <div style={{marginTop:2}}>
                  <div style={lbl}>mercado{conVar?` · ${vSelPoke.etiqueta}`:""}</div>
                  {mkt
                    ?<div style={{fontFamily:"'Caveat',cursive",fontSize:28,fontWeight:700,color:"#5c9cff",lineHeight:1}}>{fmtUSD(mkt)}</div>
                    :<div style={{...f,fontSize:12,color:dd.precioSinRef?"#d9a441":"rgba(255,255,255,0.3)"}}>{dd.precioSinRef?"sin precio confiable":"sin precio aún"}</div>}
                  {carta&&marcaViejo(carta,10)}
                  {dd.codigo&&<div data-t="codigo" style={{...f,fontSize:10,fontWeight:700,letterSpacing:1,color:"#aaa"}}>{dd.codigo}</div>}
                  {(lowV||highV)&&<div style={{...f,fontSize:10,color:"rgba(255,255,255,0.35)",marginTop:1}}>rango {lowV?fmtUSD(lowV):"—"} – {highV?fmtUSD(highV):"—"}</div>}
              {detalle.fm&&<div data-t="fueron-meta" style={{...f,fontSize:11,marginTop:4,color:detalle.fm.estado==="rotada"?"#d9a066":"#9ad0a0"}}>🏆 {detalle.fm.porResultados?"Meta por resultados":"Fue meta"} · pico {Math.round(detalle.fm.pico*100)}%{detalle.fm.temporada?` (${detalle.fm.temporada.slice(0,2)}–${detalle.fm.temporada.slice(2)})`:""} · top 8 en {Math.max(0,...Object.values(detalle.fm.top8||{}))} listas · {detalle.fm.estado==="rotada"?`rotó (letra ${(detalle.fm.marcas||[]).join("/")||"?"})`:detalle.fm.estado==="fuera"?"legal pero fuera del meta":detalle.fm.estado==="vigente"?"en el meta actual":"sin letra"}</div>}
{detalle.fm&&detalle.fm.min!=null&&<div data-t="minimo" style={{...f,fontSize:11,marginTop:4,color:detalle.fm.sobreMin!=null&&detalle.fm.sobreMin<=0.15?"#7fe08a":"#9aa"}}>📉 mínimo histórico ${detalle.fm.min.toFixed(2)} ({detalle.fm.minMes}) · hoy {detalle.fm.sobreMin==null?"—":(detalle.fm.sobreMin>=0?"+":"")+Math.round(detalle.fm.sobreMin*100)+"%"}{detalle.fm.sobreMin!=null&&detalle.fm.sobreMin<=0.15?" · cerca del mínimo":""}</div>}
{detalle.meta&&<div data-t="meta" style={{...f,fontSize:11,marginTop:4,color:"#9ad0a0"}}>🏆 Meta: {Math.round(detalle.meta.uso*100)}% de los mazos la juegan · hasta {detalle.meta.copias} copias · {detalle.meta.mazos.map(m=>`${m.nombre} ${Math.round(m.pct)}%`).join(", ")}</div>}
{(()=>{   // TCGmatch para todo Pokécripto: precio local por variante (solo la principal es exacta; las demás se estiman) y enlace a su página para confirmar
  const par=detalle.tcgcsvPid?[String(detalle.tcgcsvPid),detalle.tcgcsvSub]:(detalle.precioProd?String(detalle.precioProd).split("|"):null);
  if(!par||!tcgOficial||!tcgOficial.items) return null;
  const tm=tcgOficial.items[par[0]], clp=n=>n==null?"—":"$"+Math.round(n).toLocaleString("es-CL"), estilo={...f,fontSize:11,marginTop:4}, sub=par[1];
  const enlace=<a data-t="tcgmatch-enlace" href={tm&&tm.id?`https://tcgmatch.cl/producto/catalogo/${tm.id}`:"https://tcgmatch.cl/cartas/busqueda/tcg=pokemon&q="+encodeURIComponent(detalle.name||"")} target="_blank" rel="noopener noreferrer" style={{color:"#e8b86d",textDecoration:"underline",marginLeft:6}}>{tm&&tm.id?"↗ ver en TCGmatch":"↗ buscar en TCGmatch"}</a>;
  if(!tm||tm.sinPagina) return <div style={{...estilo,color:"rgba(255,255,255,0.35)"}}>🇨🇱 TCGmatch: {tm?"esta carta no está en TCGmatch":"sin dato local aún"}{enlace}</div>;
  if(tm.m==null) return <div style={{...estilo,color:"rgba(255,255,255,0.35)"}}>🇨🇱 TCGmatch: sin precio aún{enlace}</div>;
  const dd2=diasDesde(tm.t), viejo=dd2!=null&&dd2>24, propia=!tm.pr||tm.pr===sub;
  if(propia) return <div data-t="tcgmatch" style={{...estilo,color:tm.v>0?"#e8b86d":"#8a7a5c"}}>🇨🇱 TCGmatch {clp(tm.m)} · desde {clp(tm.lo)} · {tm.v} {tm.v===1?"vendedor":"vendedores"}{tm.v===0?" (referencia: nadie lo vende hoy)":""}{viejo?" · ⏳ desactualizado":""}{enlace}</div>;
  const est=tm.usd>0&&detalle.tcgMarket>0?tm.m*detalle.tcgMarket/tm.usd:null;
  return <div data-t="tcgmatch" style={{...estilo,color:"#8a7a5c"}}>🇨🇱 {est?`≈ ${clp(est)} (estimado)`:"sin dato local"} · TCGmatch solo precia la versión {tm.pr}{viejo?" · ⏳ desactualizado":""}{enlace}</div>; })()}
{esWatch&&(()=>{ const pidW=String(detalle.tcgcsvPid||String(detalle.tcgcsvKey||detalle.precioProd||"").split("|")[0]); const tm=tcgmatch&&tcgmatch.items&&tcgmatch.items[pidW];
                if(!tm) return null;
                if(tm.clpMercado==null) return <div style={{...f,fontSize:10,color:"rgba(255,255,255,0.35)",marginTop:3}}>🇨🇱 TCGmatch: sin precio aún</div>;
                const dias=diasDesde(tm.actualizado), clp=n=>n==null?"—":"$"+Math.round(n).toLocaleString("es-CL");
                return <div data-t="tcgmatch" style={{...f,fontSize:11,color:tm.vendedores>0?"#e8b86d":"#8a7a5c",marginTop:4}}>🇨🇱 TCGmatch {clp(tm.clpMercado)} · desde {clp(tm.clpMin)} · {tm.vendedores} {tm.vendedores===1?"vendedor":"vendedores"}{tm.vendedores===0?" (precio de referencia, nadie lo vende hoy)":""}{tm.viejo||(dias!=null&&dias>3)?" · ⏳ desactualizado":""}</div>; })()}
                </div>
                <div style={{...f,fontSize:11,color:"#aaa",display:"flex",gap:8,flexWrap:"wrap"}}>
                  {esWatch&&objetivo&&<span style={{color:objAlcanzado?"#4caf80":"#ddd"}}>🎯 {fmtUSD(objetivo)}{objAlcanzado?" · alcanzado":""}</span>}
                  {!esWatch&&cons&&pagado>0&&<span>pagué {fmtUSD(pagado)}</span>}
                  {esCarpeta&&detalle.precioVentaUSD>0&&<span style={{color:detalle.tcgMarket?(detalle.precioVentaUSD>detalle.tcgMarket?"#4caf80":"#e57373"):"#aaa"}}>venta {fmtUSD(detalle.precioVentaUSD)}</span>}
                </div>
                {datosLinea.length>0&&<div style={{...f,fontSize:10,color:"#888"}}>{datosLinea.join(" · ")}</div>}
                {avisoH&&<div data-t="aviso-historial" style={{...f,fontSize:10,color:"#c9a227"}}>{avisoH}</div>}
                {dd.notas&&<div style={{fontFamily:"'Caveat',cursive",fontSize:13,color:"rgba(255,255,255,0.5)",fontStyle:"italic",display:"-webkit-box",WebkitLineClamp:1,WebkitBoxOrient:"vertical",overflow:"hidden"}}>"{dd.notas}"</div>}
                <div style={{marginTop:"auto"}}>
                  {false&&<button onClick={()=>abrirRevisionCarta(detalle.id)} style={{...f,fontSize:9,fontWeight:700,border:"1px solid rgba(255,255,255,0.2)",background:"transparent",color:"rgba(255,255,255,0.6)",borderRadius:99,padding:"2px 8px",cursor:"pointer"}}>🔍 revisar precio</button>}
                </div>
              </div>
            </div>
            {/* variantes (holo, reverse, Poké Ball, logo de tipo, sellos): mismo formato que Yu-Gi-Oh!/Digimon */}
            {!esPoke&&<EfectoCarta juego={juego} nombre={detalle.name}/>}
            {esPoke&&<PanelVariantesPokemon vs={vsPoke} filas={filasPoke} selKey={claveSelPoke} onSel={elegirVarPoke} onMarcar={filaBasePoke?marcarVarPoke:null}/>}
            {/* métricas y variación por periodo: una sola rejilla de 4 columnas (ATH · ATL · σ · 7D / 30D · 90D · 180D · 360D) */}
            {hist.length>=2&&(()=>{
              const deltas=computeTimeframeDeltas(hist);
              const celdas=[
                ...metricas.map(m=>({label:m.label,txt:m.val?fmtUSD(parseFloat(m.val)):"—",color:m.val?m.color:"rgba(255,255,255,0.2)",sub:m.date?fmtDateShort(m.date):""})),
                ];
              return(
                <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,flex:"none"}}>
                  {celdas.map(c=>(
                    <div key={c.label} style={{background:"#1a1a1a",borderRadius:8,padding:"6px 8px",minWidth:0}}>
                      <div style={{display:"flex",justifyContent:"space-between",gap:4,...lbl}}><span>{c.label}</span><span style={{letterSpacing:0}}>{c.sub}</span></div>
                      <div style={{fontFamily:"'Caveat',cursive",fontSize:16,fontWeight:700,color:c.color,lineHeight:1.15,whiteSpace:"nowrap"}}>{c.txt}</div>
                    </div>
                  ))}
                </div>
              );
            })()}
            {/* gráfico: la tarjeta absorbe todo el alto libre y el gráfico la llena de lado a lado */}
            {hist.length>=2?(
              <div style={{flex:"none",background:"#1a1a1a",borderRadius:10,padding:"10px 12px",display:"flex",flexDirection:"column"}}>
                <div style={{flex:"none",display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                  <div style={{...lbl,letterSpacing:2}}>historial{conVar?` · ${vSelPoke.corta}`:""} · {hist.length}</div>
                  
                </div>
                <GraficoPrecio history={hist} range={darkDetailRange} onRange={r=>{setDarkDetailRange(r);setSelectedPoint(null);}} precioVenta={esCarpeta?detalle.precioVentaUSD:esWatch?objetivo:undefined}
                  onSelectPoint={p=>setSelectedPoint(selectedPoint?.date===p.date&&selectedPoint?.market===p.market?null:p)}/>
                {selectedPoint&&(
                  <div style={{flex:"none",marginTop:6,display:"flex",alignItems:"center",gap:8,borderTop:"1px dashed #2a2a2a",paddingTop:6}}>
                    <span style={{fontFamily:"'Caveat',cursive",fontSize:15,fontWeight:700,color:"#fff"}}>{fmtUSD(selectedPoint.market)}</span>
                    <span style={{...f,fontSize:10,color:"rgba(255,255,255,0.4)",flex:1}}>{selectedPoint.agg?`${selectedPoint.date.slice(0,7)} · media${selectedPoint.low>0&&selectedPoint.high>0?` · mín ${fmtUSD(selectedPoint.low)} · máx ${fmtUSD(selectedPoint.high)}`:""}`:selectedPoint.date}</span>
                    {selectedPoint.agg?null:confirmDelSnap?.date===selectedPoint.date&&confirmDelSnap?.market===selectedPoint.market
                      ?<>
                        <span style={{...f,fontSize:11,color:"#ff8080"}}>¿borrar?</span>
                        <button onClick={()=>deleteSnapshot(filaGraf,selectedPoint)} style={{background:"#e53935",border:"none",borderRadius:6,padding:"3px 10px",cursor:"pointer",...f,fontSize:11,color:"#fff"}}>sí</button>
                        <button onClick={()=>setConfirmDelSnap(null)} style={{background:"transparent",border:"1px dashed #444",borderRadius:6,padding:"3px 10px",cursor:"pointer",...f,fontSize:11,color:"#999"}}>no</button>
                      </>
                      :<button onClick={()=>setConfirmDelSnap(selectedPoint)} disabled={!(filaGraf&&filaGraf.id)}
                        style={{background:"transparent",border:"1px dashed #5a2020",borderRadius:8,padding:"3px 9px",...f,fontSize:10,color:"#e08080",cursor:(filaGraf&&filaGraf.id)?"pointer":"default"}}>× borrar</button>}
                  </div>
                )}
              </div>
            ):(
              <div style={{flex:"1 1 150px",minHeight:90,background:"#1a1a1a",borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",...f,fontSize:11,color:"rgba(255,255,255,0.3)",textAlign:"center",padding:"0 16px"}}>
                el historial aparece cuando haya al menos dos snapshots de precio
              </div>
            )}
            {/* acciones en una sola fila, según el contexto */}
            <div style={{display:"flex",gap:6,flex:"none"}}>
              {ctx==="coleccion"&&catalogEntry&&conVar&&filaBasePoke&&<button data-t="tengo" onClick={()=>marcarConPreguntas(filasPoke,vSelPoke,marcarVarPoke)} style={btnAcc(consV?"transparent":"#2e7d52",consV?"#999":"#fff")}>{consV?"↺ volver a hunting":"✓ marcar conseguida"}</button>}
              {ctx==="coleccion"&&catalogEntry&&!(conVar&&filaBasePoke)&&<button onClick={()=>toggleDark(detalle.cardId)} style={btnAcc(cons?"transparent":"#2e7d52",cons?"#999":"#fff")}>{cons?"↺ volver a hunting":"✓ marcar conseguida"}</button>}
              {carta&&<>
                {carta.estado==="hunting"&&<button onClick={()=>updCarta(carta.id,{estado:"sin_publicar",fechaCompra:carta.fechaCompra||hoy})} style={btnAcc("#7c4dff")}>✓ ya la conseguí</button>}
                {esCarpeta&&carta.estado!=="vendida"&&carta.estado!=="hunting"&&<>
                  <button onClick={()=>updCarta(carta.id,{estado:carta.estado==="sin_publicar"?"a_la_venta":"sin_publicar"})} style={btnAcc("#2a2a2a")}>{carta.estado==="sin_publicar"?"🏷️ a la venta":"📦 quitar"}</button>
                  <button onClick={()=>setVendModal(true)} style={btnAcc("#2e7d52")}>✓ vender</button>
                </>}
                <button onClick={()=>{setEditFields({costoUSD:carta.costoUSD||0,precioVentaUSD:carta.precioVentaUSD||0,condicion:carta.condicion||"NM",notas:carta.notas||"",carpeta:carta.carpeta||cats[0],fechaCompra:carta.fechaCompra||hoy,cantidad:carta.cantidad||1,precioObjetivo:carta.precioObjetivo||""});setEditMode(true);}} style={btnAcc("transparent","#999")}>{esWatch?"✎ objetivo":"✎ editar"}</button>
                {ctx==="coleccion"
                  ?(conVar&&filaBasePoke&&<button onClick={()=>marcarConPreguntas(filasPoke,vSelPoke,marcarVarPoke)} title="quitar esta variante de tu inventario"
                      style={btnAcc("transparent","#777",{flex:"none",padding:"10px 12px"})}>🗑</button>)
                  :<button onClick={()=>{if(window.confirm(`¿Eliminar ${carta.name}?`)){deleteCarta(carta.id);cerrar();}}} title="eliminar carta"
                      style={btnAcc("transparent","#777",{flex:"none",padding:"10px 12px"})}>🗑</button>}
              </>}
            </div>
          </div>
        </div>
      </div>
      {/* Edición: formulario en hoja emergente (lineamiento: los emergentes son para formularios) */}
      {editMode&&carta&&(
        <div onClick={()=>setEditMode(false)} style={{position:"fixed",inset:0,zIndex:700,background:"rgba(0,0,0,0.6)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
          <div onClick={e=>e.stopPropagation()} style={{position:"relative",width:"min(96vw,420px)",background:"#111",borderRadius:"16px 16px 0 0",padding:"22px 20px 28px",maxHeight:"90vh",overflowY:"auto",boxSizing:"border-box"}}>
            <BotonCerrar onClick={()=>setEditMode(false)}/>
            <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff",marginBottom:12}}>✎ {carta.name}</div>
            {editFields.carpeta!=="Price Watch"&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
              {[{k:"costoUSD",l:"Costo USD"},{k:"precioVentaUSD",l:"Precio venta USD"}].map(({k,l})=>(
                <div key={k}>
                  <div style={lblForm}>{l}</div>
                  <input type="number" step="0.01" value={editFields[k]||""} onChange={e=>setEditFields(fl=>({...fl,[k]:e.target.value}))} style={inputSt}/>
                </div>
              ))}
            </div>}
            {editFields.carpeta!=="Price Watch"&&<div style={{marginBottom:10}}>
              <div style={lblForm}>Cantidad</div>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <button onClick={()=>setEditFields(fl=>({...fl,cantidad:Math.max(1,(fl.cantidad||1)-1)}))} style={{width:28,height:28,borderRadius:6,border:"1px dashed #444",background:"transparent",fontSize:16,cursor:"pointer",color:"#ccc"}}>−</button>
                <span style={{fontFamily:"'Caveat',cursive",fontSize:22,fontWeight:700,color:"#fff",minWidth:28,textAlign:"center"}}>{editFields.cantidad||1}</span>
                <button onClick={()=>setEditFields(fl=>({...fl,cantidad:(fl.cantidad||1)+1}))} style={{width:28,height:28,borderRadius:6,border:"1px dashed #444",background:"transparent",fontSize:16,cursor:"pointer",color:"#ccc"}}>+</button>
              </div>
            </div>}
            <div style={{marginBottom:10}}>
              <div style={lblForm}>Carpeta</div>
              <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                {cats.map(c=><button key={c} onClick={()=>setEditFields(fl=>({...fl,carpeta:c}))} style={chipSt(editFields.carpeta===c)}>{c}</button>)}
              </div>
            </div>
            <div style={{marginBottom:10}}>
              <div style={lblForm}>Condición</div>
              <div style={{display:"flex",gap:4}}>
                {CONDICIONES.map(c=><button key={c} onClick={()=>setEditFields(fl=>({...fl,condicion:c}))} style={{...chipSt(editFields.condicion===c),flex:1,padding:"5px 4px"}}>{c}</button>)}
              </div>
            </div>
            <div style={{marginBottom:10}}>
              <div style={lblForm}>Notas</div>
              <textarea value={editFields.notas||""} onChange={e=>setEditFields(fl=>({...fl,notas:e.target.value}))} rows={2} style={{...inputSt,borderRadius:8,padding:"8px 10px",fontSize:13,resize:"none"}}/>
            </div>
            {editFields.carpeta==="Price Watch"&&<div style={{marginBottom:10}}>
              <div style={lblForm}>Precio objetivo USD (opcional)</div>
              <input type="number" step="0.01" value={editFields.precioObjetivo||""} onChange={e=>setEditFields(fl=>({...fl,precioObjetivo:e.target.value}))} style={inputSt}/>
            </div>}
            <div style={{display:"flex",gap:8}}>
              <button onClick={()=>{updCarta(carta.id,{costoUSD:parseFloat(editFields.costoUSD)||0,costoPreguntado:true,precioVentaUSD:parseFloat(editFields.precioVentaUSD)||0,condicion:editFields.condicion,notas:editFields.notas||"",carpeta:editFields.carpeta,cantidad:editFields.cantidad||1,precioObjetivo:editFields.precioObjetivo?parseFloat(editFields.precioObjetivo):null});
                if((editFields.carpeta==="Price Watch")!==(carta.carpeta==="Price Watch")) encolarPokecriptoPending([{id:carta.id,_patch:{carpeta:editFields.carpeta}}]); // el bot refresca Price Watch primero y todos los días
                setEditMode(false);}}
                style={{flex:1,background:"#fff",border:"none",borderRadius:8,padding:"10px",...f,fontSize:13,color:"#111",cursor:"pointer",fontWeight:600}}>guardar</button>
              <button onClick={()=>setEditMode(false)} style={{background:"transparent",border:"1px dashed #444",borderRadius:8,padding:"10px 14px",...f,fontSize:13,color:"#999",cursor:"pointer"}}>cancelar</button>
            </div>
            {hist.length>0&&<button onClick={()=>{if(window.confirm(`¿Resetear historial de ${carta.name}? Se borran ${hist.length} snapshots.`)){updCarta(carta.id,{priceHistory:[],tcgMarket:null,tcgLow:null,tcgHigh:null,tcgUpdated:null});setEditMode(false);}}}
              style={{marginTop:12,width:"100%",background:"transparent",border:"1px dashed #5a2020",borderRadius:8,padding:"8px",...f,fontSize:11,color:"#e08080",cursor:"pointer"}}>↺ resetear historial de precios</button>}
          </div>
        </div>
      )}
      {/* Venta: hoja oscura por encima del detalle */}
      {vendModal&&carta&&(
        <div onClick={()=>setVendModal(false)} style={{position:"fixed",inset:0,zIndex:700,background:"rgba(0,0,0,0.6)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
          <div onClick={e=>e.stopPropagation()} style={{position:"relative",width:"min(96vw,420px)",background:"#111",borderRadius:"16px 16px 0 0",padding:"24px 20px 40px"}}>
            <BotonCerrar onClick={()=>setVendModal(false)}/>
            <div style={{fontFamily:"'Caveat',cursive",fontSize:22,fontWeight:700,color:"#fff",marginBottom:16}}>✓ registrar venta</div>
            <div style={{marginBottom:12}}>
              <div style={{...f,fontSize:10,color:"#777",letterSpacing:2,marginBottom:6}}>PRECIO USD</div>
              <input autoFocus type="number" step="0.01" value={vendPrecio} onChange={e=>setVendPrecio(e.target.value)} style={{...inputSt,border:"1.5px solid #444",borderRadius:8,padding:"10px 12px",fontSize:18,fontFamily:"'Caveat',cursive"}}/>
            </div>
            <div style={{marginBottom:16}}>
              <div style={{...f,fontSize:10,color:"#777",letterSpacing:2,marginBottom:6}}>FECHA</div>
              <input type="date" value={vendFecha} onChange={e=>setVendFecha(e.target.value)} style={{...inputSt,width:"auto",borderRadius:8,padding:"8px 10px"}}/>
            </div>
            <button onClick={()=>{marcarVendida(carta.id,vendPrecio,vendFecha);setVendModal(false);cerrar();}}
              style={{width:"100%",background:"#2e7d52",border:"none",borderRadius:10,padding:"13px",fontFamily:"'Caveat',cursive",fontSize:18,color:"#fff",cursor:"pointer"}}>confirmar venta</button>
          </div>
        </div>
      )}
    </>);
  }

  // ── HISTORIAL DE SNAPSHOTS DE PRECIOS (nov-2026): vista propia con filtros para ver cómo cambia una colección o carpeta ──
  // Derivado 100% de priceHistory de cada carta (sin backend ni archivo aparte). Dos modos: "ultimo" = lo que cambió en una
  // fecha de snapshot (con ◀▶ entre fechas) y 7/30/90 d = cambio neto de cada carta entre su precio de hace N días (o su
  // primer snapshot, si es más nuevo) y el último. Los filtros se combinan: colección/carpeta, dirección y tenencia.
    const HIST_ORDENES=[["cambio","mayor cambio"],["suben","mayor subida"],["bajan","mayor baja"],["valor","valor"],["nombre","nombre"]];
  function calcularHistorial(){
    const tieneHist=c=>(c.priceHistory||[]).some(h=>h.market!=null);
    const enGrupo=c=>histGrupo?carpetaDeInv(c)===histGrupo:!histOcultos.includes(carpetaDeInv(c));
    const enTenencia=c=>histTen==="todas"||(histTen==="tengo"?c.estado!=="hunting":c.estado==="hunting");
    const todas=inv.filter(tieneHist);
    const base=todas.filter(c=>enGrupo(c)&&enTenencia(c));
    const fechasSet=new Set();
    base.forEach(c=>(c.priceHistory||[]).forEach(h=>{ if(h.market!=null) fechasSet.add(h.date); }));
    const fechas=[...fechasSet].sort().reverse();
    let fecha=null, entradas=[];
    const pct=(nuevo,prev)=>(prev>0?(nuevo-prev)/prev*100:null);
    if(histPeriodo==="ultimo"){
      fecha=fechas.includes(historialFecha)?historialFecha:fechas[0];
      for(const c of base){
        const hist=c.priceHistory||[];
        for(let i=0;i<hist.length;i++){
          const cur=hist[i];
          if(cur.market==null||cur.date!==fecha) continue;
          const prev=i>0?hist[i-1]:null;
          const ok=prev?.market&&fuenteCompatible(prev,cur)&&!cur.corte;
          entradas.push({carta:c,prevMarket:prev?.market??null,newMarket:cur.market,delta:ok?pct(cur.market,prev.market):null});
        }
      }
    }else if(fechas.length){
      const dias=parseInt(histPeriodo,10);
      const corte=new Date(new Date(fechas[0]+"T12:00:00")-dias*86400000).toISOString().slice(0,10);
      for(const c of base){
        const hist=ultimoSegmento(c.priceHistory||[]); // lote 1: solo el tramo posterior al último corte
        if(!hist.length) continue;
        const cur=hist[hist.length-1];
        const antes=hist.filter(h=>h.date<=corte);
        const prev=antes.length?antes[antes.length-1]:(hist.length>1?hist[0]:null);
        const ok=prev&&prev!==cur&&prev.market&&fuenteCompatible(prev,cur);
        entradas.push({carta:c,prevMarket:prev?.market??null,newMarket:cur.market,delta:ok?pct(cur.market,prev.market):null});
      }
    }
    const dirOk=e=>histDir==="todas"||(histDir==="suben"?e.delta!=null&&e.delta>0:histDir==="bajan"?e.delta!=null&&e.delta<0:e.delta==null);
    entradas=entradas.filter(dirOk);
    const abs=e=>(e.delta==null?-1:Math.abs(e.delta));
    const orden={
      cambio:(a,b)=>abs(b)-abs(a),
      suben:(a,b)=>(b.delta??-Infinity)-(a.delta??-Infinity),
      bajan:(a,b)=>(a.delta??Infinity)-(b.delta??Infinity),
      valor:(a,b)=>(b.newMarket||0)-(a.newMarket||0),
      nombre:(a,b)=>String(a.carta.name||"").localeCompare(String(b.carta.name||"")),
    }[histOrden]||((a,b)=>abs(b)-abs(a));
    entradas.sort(orden);
    // Resumen: valor de lo filtrado antes y ahora, solo con las cartas que tienen punto de comparación.
    const comp=entradas.filter(e=>e.prevMarket!=null&&e.delta!=null);
    const antes=comp.reduce((a,e)=>a+e.prevMarket,0), ahora=comp.reduce((a,e)=>a+e.newMarket,0);
    const resumen={n:entradas.length,comparadas:comp.length,antes,ahora,delta:ahora-antes,pct:antes>0?(ahora-antes)/antes*100:null};
    const presentes=new Set(todas.map(c=>carpetaDeInv(c)).filter(Boolean));
    const fijas=[FIJA1,"Staples & Meta","Price Watch"];
    const grupos=[...fijas.filter(g=>presentes.has(g)),...[...presentes].filter(g=>!fijas.includes(g)&&!NOMBRES_COLECCIONES.includes(g)).sort(),...NOMBRES_COLECCIONES.filter(g=>presentes.has(g))];
    return {fechas,fecha,entradas,resumen,grupos,hayHistoria:todas.length>0,ocultas:grupos.filter(g=>histOcultos.includes(g)).length};
  }

  // ── VISTA BUSCAR ─────────────────────────────────────────────────────────────
  if(!esPoke&&view==="buscar"&&buscador) return buscador({volver:()=>setView("coleccion"),carpetas:cats,crearCarpeta:nombre=>saveCarpetas([...(cats.includes(nombre)?cats:[...cats,nombre])])});
  if(!esPoke&&view==="colecciones_menu"&&explorador) return explorador({volver:()=>setView("coleccion")});
  if(view==="buscar"){
    return(
      <MarcoPoke scrollRef={mainRef}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
          <button onClick={()=>{setView("coleccion");setResults([]);setQuery("");}} style={{background:"transparent",border:"none",fontSize:20,color:"#bbb",cursor:"pointer",padding:0}}>←</button>
          <span style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff"}}>agregar carta</span>
        </div>
        <div style={{display:"flex",gap:8,marginBottom:14}}>
          <input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&doSearch()}
            autoFocus placeholder="nombre · sv3-125 · OBF 125"
            style={{flex:1,border:"none",borderBottom:"2px solid #666",padding:"8px 4px",fontSize:18,fontFamily:"'Caveat',cursive",outline:"none",background:"transparent",color:"#fff"}}/>
          <button onClick={doSearch} style={{background:"#fff",color:"#111",border:"none",borderRadius:8,padding:"8px 16px",fontFamily:"'Caveat',cursive",fontSize:15,cursor:"pointer"}}>buscar</button>
        </div>
        {/* Zoom de imagen */}
        {renderZoom()}
        <PokeLoader active={loading}/>
        {!loading&&searchErr&&<div style={{textAlign:"center",padding:16,fontFamily:"'DM Sans',sans-serif",fontSize:13,color:"#c00"}}>{searchErr}</div>}
        {results.map(card=>{
          const p=getPrimaryPrice(card);
          const cacheEntry=cache[card.id];
          const tcgPrice=null;   // issue #48: sin precios de otra fuente
          const yaInv=inv.some(c=>c.cardId===card.id&&c.carpeta!=="Price Watch");   // ya la tengo / está en mi pool
          const yaWatch=inv.some(c=>c.cardId===card.id&&c.carpeta==="Price Watch"); // ya la estoy siguiendo
          const dark=isDarkCard(card);
          return(
            <div key={card.id} style={{padding:"12px 0",borderBottom:"1px solid #1f1f1f"}}>
              <div style={{display:"flex",gap:10,alignItems:"flex-start"}}>
                <div style={{position:"relative",flexShrink:0,cursor:"pointer"}} onClick={()=>setZoomImage(card.images?.large||card.images?.small||null)}>
                  {card.images?.small&&<img src={card.images.small} alt={card.name} style={{width:52,borderRadius:6,boxShadow:"0 2px 8px rgba(0,0,0,0.12)"}}/>}
                  {dark&&<span style={{position:"absolute",top:-4,right:-4,fontSize:11}}>⚫</span>}
                  <div style={{position:"absolute",bottom:2,right:2,background:"rgba(0,0,0,0.5)",borderRadius:3,padding:"1px 3px",fontSize:8,color:"#fff"}}>🔍</div>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontFamily:"'Caveat',cursive",fontSize:18,fontWeight:700,lineHeight:1.2,color:"#fff"}}>{card.name}</div>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#888",marginTop:1}}>{card.set?.name} · #{card.number}{card.rarity?` · ${card.rarity}`:""}</div>
                  {tcgPrice&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,fontWeight:700,color:"#2e7d52",marginTop:4}}>{fmtUSD(tcgPrice)} <span style={{fontWeight:400,color:"#777",fontSize:10}}>TCGPlayer</span></div>}
                </div>
                <div style={{display:"flex",alignItems:"center",gap:6,flexShrink:0,alignSelf:"center"}}>
                  {esPoke?null:yaWatch
                    ?<span style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#2e7d52",padding:"6px"}}>🎯 siguiéndola</span>
                    :<button onClick={()=>{setAddingCard(card);setNewForm(f=>({...f,precioVentaUSD:tcgPrice?tcgPrice.toFixed(2):"",carpeta:"Price Watch",destino:"watch",precioObjetivo:""}));}}
                      title="seguir su precio en Price Watch" style={{background:"transparent",border:"1px dashed #555",borderRadius:8,padding:"7px 9px",cursor:"pointer",fontSize:13}}>🎯</button>}
                  {yaInv
                    ?<span style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",padding:"6px"}}>ya en tu pool</span>
                    :<button onClick={()=>{setAddingCard(card);setNewForm(f=>({...f,precioVentaUSD:tcgPrice?tcgPrice.toFixed(2):"",destino:"inventario",carpeta:isDarkCard(card)?"Dark Collection":(cats.find(c=>c!=="Price Watch")||FIJA1)}));}}
                      style={{background:"#fff",border:"none",borderRadius:8,padding:"7px 12px",cursor:"pointer",fontFamily:"'Caveat',cursive",fontSize:14,color:"#111"}}>+ agregar</button>}
                </div>
              </div>
            </div>
          );
        })}
        {/* Modal agregar */}
        {addingCard&&(
          <div onClick={()=>setAddingCard(null)} style={{position:"fixed",inset:0,zIndex:500,background:"rgba(0,0,0,0.55)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
            <div onClick={e=>e.stopPropagation()} style={{width:"min(96vw,420px)",position:"relative",background:"#111",borderRadius:"16px 16px 0 0",padding:"22px 20px 40px",maxHeight:"90vh",overflowY:"auto"}}>
              <BotonCerrar onClick={()=>setAddingCard(null)}/>
              <div style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:16}}>
                {addingCard.images?.small&&<img src={addingCard.images.small} style={{width:52,borderRadius:6,flexShrink:0,cursor:"pointer"}} onClick={()=>setZoomImage(addingCard.images?.large||addingCard.images?.small)}/>}
                <div>
                  <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff",lineHeight:1.1}}>{addingCard.name}</div>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#888",marginTop:2}}>{addingCard.set?.name} · #{addingCard.number}</div>
                </div>
              </div>
              <SelectorVariantePoke set={addingCard.set?.name} number={addingCard.number} name={addingCard.name} valor={varianteNueva} onChange={setVarianteNueva}/>
              {/* Destino (12-oct-2026): en posesión (inventario normal) · hunting (la busco para completar una colección, va a la
                  carpeta que elija) · price watch (solo sigo su precio y me avisa al llegar a mi objetivo; va siempre a Price Watch).
                  Antes hunting y Price Watch se pisaban: las dos eran "no la tengo, trackeo el precio". */}
              <div style={{display:"flex",gap:0,marginBottom:16,border:"1.5px solid #444",borderRadius:10,overflow:"hidden"}}>
                {[["inventario","📦 en posesión"],["hunting","🗡️ hunting"],["watch","🎯 price watch"]].filter(([k])=>!(esPoke&&k==="watch")).map(([k,l])=>(
                  <button key={k} onClick={()=>setNewForm(f=>({...f,destino:k,carpeta:k==="watch"?"Price Watch":(f.carpeta==="Price Watch"?(cats.find(c=>c!=="Price Watch")||"MLP"):f.carpeta)}))}
                    style={{flex:1,padding:"8px 0",background:newForm.destino===k?"#fff":"transparent",color:newForm.destino===k?"#111":"#999",
                      border:"none",cursor:"pointer",fontFamily:"'Caveat',cursive",fontSize:14,fontWeight:700}}>
                    {l}
                  </button>
                ))}
              </div>
              {newForm.destino!=="watch"&&<div style={{marginBottom:12}}>
                <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:6}}>Carpeta</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {cats.filter(c=>c!=="Price Watch").map(c=><button key={c} onClick={()=>setNewForm(f=>({...f,carpeta:c}))}
                    style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,padding:"5px 12px",borderRadius:8,border:"1px dashed #444",background:newForm.carpeta===c?"#fff":"transparent",color:newForm.carpeta===c?"#111":"#999",cursor:"pointer"}}>{c}</button>)}
                </div>
              </div>}
              {newForm.destino==="watch"&&(
                <div style={{marginBottom:12}}>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:4}}>🎯 Me avisa cuando baje a (USD, opcional) — la sigo sin comprarla</div>
                  <input type="number" step="0.01" value={newForm.precioObjetivo||""} onChange={e=>setNewForm(f=>({...f,precioObjetivo:e.target.value}))} placeholder="ej: 2.50"
                    style={{width:"100%",border:"1px dashed #444",borderRadius:6,padding:"6px 8px",fontSize:14,fontFamily:"'DM Sans',sans-serif",outline:"none",boxSizing:"border-box",color:"#fff"}}/>
                </div>
              )}
              <div style={{display:"grid",gridTemplateColumns:newForm.destino!=="inventario"?"1fr":"1fr 1fr",gap:10,marginBottom:12}}>
                {newForm.destino==="inventario"&&(
                  <div>
                    <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:4}}>Lo que pagué USD (0 si fue regalo)</div>
                    <input type="number" step="0.01" value={newForm.costoUSD} onChange={e=>setNewForm(f=>({...f,costoUSD:e.target.value}))} placeholder="ej: 8.50"
                      style={{width:"100%",border:"1px dashed #444",borderRadius:8,padding:"8px 10px",fontSize:16,fontFamily:"'Caveat',cursive",outline:"none",boxSizing:"border-box",color:"#fff"}}/>
                  </div>
                )}
                <div>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:4}}>{newForm.destino!=="inventario"?"Precio de referencia USD (opcional)":"Precio venta USD"}</div>
                  <input type="number" step="0.01" value={newForm.precioVentaUSD} onChange={e=>setNewForm(f=>({...f,precioVentaUSD:e.target.value}))} placeholder="ej: 15.00"
                    style={{width:"100%",border:"1px dashed #444",borderRadius:8,padding:"8px 10px",fontSize:16,fontFamily:"'Caveat',cursive",outline:"none",boxSizing:"border-box",color:"#fff"}}/>
                </div>
              </div>
              {newForm.destino==="inventario"&&(
                <div style={{marginBottom:12}}>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:6}}>Cantidad</div>
                  <div style={{display:"flex",alignItems:"center",gap:10}}>
                    <button onClick={()=>setNewForm(f=>({...f,cantidad:Math.max(1,(f.cantidad||1)-1)}))} style={{width:32,height:32,borderRadius:8,border:"1px dashed #444",background:"transparent",fontSize:18,cursor:"pointer",color:"#999"}}>−</button>
                    <span style={{fontFamily:"'Caveat',cursive",fontSize:26,fontWeight:700,color:"#fff",minWidth:32,textAlign:"center"}}>{newForm.cantidad||1}</span>
                    <button onClick={()=>setNewForm(f=>({...f,cantidad:(f.cantidad||1)+1}))} style={{width:32,height:32,borderRadius:8,border:"1px dashed #444",background:"transparent",fontSize:18,cursor:"pointer",color:"#999"}}>+</button>
                  </div>
                </div>
              )}
              <div style={{marginBottom:12}}>
                <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:6}}>Condición</div>
                <div style={{display:"flex",gap:6}}>
                  {CONDICIONES.map(c=><button key={c} onClick={()=>setNewForm(f=>({...f,condicion:c}))}
                    style={{flex:1,fontFamily:"'DM Sans',sans-serif",fontSize:11,padding:"6px 4px",borderRadius:8,border:"1px dashed #444",background:newForm.condicion===c?"#fff":"transparent",color:newForm.condicion===c?"#111":"#999",cursor:"pointer"}}>{c}</button>)}
                </div>
              </div>
              {newForm.destino==="inventario"&&(
                <div style={{marginBottom:14}}>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#777",marginBottom:4}}>Fecha de compra</div>
                  <input type="date" value={newForm.fechaCompra} onChange={e=>setNewForm(f=>({...f,fechaCompra:e.target.value}))}
                    style={{border:"1px dashed #444",borderRadius:8,padding:"7px 10px",fontFamily:"'DM Sans',sans-serif",fontSize:13,outline:"none",color:"#fff"}}/>
                </div>
              )}
              <button onClick={()=>agregarCarta(addingCard)} disabled={newForm.destino!=="hunting"&&!newForm.precioVentaUSD}
                style={{width:"100%",background:(newForm.destino==="hunting"||newForm.precioVentaUSD)?"#fff":"#222",border:"none",borderRadius:10,padding:"13px",fontFamily:"'Caveat',cursive",fontSize:18,color:(newForm.destino==="hunting"||newForm.precioVentaUSD)?"#111":"#555",cursor:"pointer"}}>
                {newForm.destino==="hunting"?"🗡️ agregar a hunting":"agregar al inventario"}
              </button>
            </div>
          </div>
        )}
      </MarcoPoke>
    );
  }

  // ── VISTA CARPETA (MLP / Staples / Dark desde icono) ─────────────────────────
  if(carpetaView==="Misceláneos"){
    return(
      <MarcoPoke scrollRef={mainRef}>
        <Miscelaneos volver={()=>setCarpetaView(null)}
          onAbrir={entradas=>{setMisc({entradas});setCarpetaView(null);setAutocolCarpeta("misc:todas");}}/>
        <div style={{height:32}}/>
      </MarcoPoke>
    );
  }
  if(carpetaView){
    const esDark=carpetaView==="Dark Collection";
    if(esDark){ setTimeout(()=>{setCarpetaView(null);setAutocolCarpeta("Dark Collection");},0); return null; }
    const cartasCarpeta=inv.filter(c=>c.carpeta===carpetaView);
    const fichaListCarpeta=cartasCarpeta.map(c=>c.id); // para las flechas de la ficha
    const cvView=darkView; const setCvView=setDarkView;
    const vistaC=normVista(cvView), {cols:gridCols,gap:gapC}=gridDe(cvView);
    return(
      <MarcoPoke scrollRef={mainRef}>
        {renderZoom()}
        {renderDetalleCarta()}
        {renderRevisionModal()}
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
          <button onClick={()=>setCarpetaView(null)} style={{background:"transparent",border:"none",fontSize:20,color:"#444",cursor:"pointer",padding:0}}>←</button>
          <div style={{fontFamily:"'Caveat',cursive",fontSize:22,fontWeight:700,color:"#fff"}}>{CARPETAS_ICONS[carpetaView]||"📁"} {carpetaView}</div>
          <div style={{marginLeft:"auto",display:"flex",gap:4}}>
            {VISTAS.map(v=>(
              <button key={v} data-view={v} onClick={()=>setCvView(v)}
                style={{flex:1,padding:"6px 8px",background:normVista(cvView)===v?"#fff":"transparent",color:normVista(cvView)===v?"#111":"#555",
                  border:"1px solid",borderColor:normVista(cvView)===v?"#fff":"#333",borderRadius:8,cursor:"pointer",fontSize:13}}>
                {v==="lista"?"≡":v}
              </button>
            ))}
          </div>
        </div>
                <div style={{display:"flex",gap:6,marginBottom:12,flexWrap:"wrap"}}>
          {[["sin_publicar","sin publicar"],["en_mano","en mano"],["a_la_venta","a la venta"],["vendida","vendida"]].map(([k,l])=>{
            const n=cartasCarpeta.filter(c=>c.estado===k).length;
            if(!n) return null;
            return <span key={k} style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:ESTADOS[k].color,background:ESTADOS[k].bg,borderRadius:20,padding:"3px 10px"}}>{l} {n}</span>;
          })}
        </div>
        {vistaC==="lista"
          ?<div>{cartasCarpeta.map(c=>{
            const up=c.tcgMarket&&c.precioVentaUSD;
            const color=up?(c.precioVentaUSD>c.tcgMarket?"#2e7d52":"#e53935"):"#fff";
            return(
              <div key={c.id} onClick={guardLongPressClick(()=>{abrirDetalleInv(c.id,fichaListCarpeta);})}
                style={{display:"flex",gap:10,padding:"10px 0",borderBottom:"1px solid rgba(255,255,255,0.07)",cursor:"pointer",alignItems:"center"}}>
                {(c.image||pidDeFila(c))&&<FotoFB key={c.id+"|"+(pidDeFila(c)||"")} urls={urlsMiniDeFila(c)} style={{width:40,borderRadius:5,flexShrink:0}} {...bindLongPress(fotoHdDeFila(c),"inv:"+c.id,fichaListCarpeta.map(i=>"inv:"+i))}/>}
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:13,color:"#fff",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.name}</div>
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"rgba(255,255,255,0.35)"}}>{c.condicion}{(c.cantidad||1)>1?` · ×${c.cantidad}`:""}</div>
                </div>
                <div style={{textAlign:"right",flexShrink:0}}>
                  {carpetaView==="Price Watch"
                    ?<>
                      <div style={{fontFamily:"'Caveat',cursive",fontSize:18,fontWeight:700,color:(c.precioObjetivo>0&&c.tcgMarket!=null&&c.tcgMarket<=c.precioObjetivo)?"#4caf80":"#fff"}}>{c.tcgMarket!=null?fmtUSD(c.tcgMarket):"sin precio"}</div>
                      {c.precioObjetivo>0&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"rgba(255,255,255,0.4)"}}>🎯 {fmtUSD(c.precioObjetivo)}</div>}
                      {marcaViejo(c,10)}
                    </>
                    :<>
                      <div style={{fontFamily:"'Caveat',cursive",fontSize:18,fontWeight:700,color}}>{fmtUSD(c.precioVentaUSD)}</div>
                      {c.tcgMarket&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"rgba(255,255,255,0.3)"}}>{fmtUSD(c.tcgMarket)}</div>}
                      {marcaViejo(c,10)}
                    </>}
                </div>
              </div>
            );
          })}</div>
          :<div style={{display:"grid",gridTemplateColumns:gridCols,gap:gapC}}>
            {cartasCarpeta.map(c=>{
              const up=c.tcgMarket&&c.precioVentaUSD;
              const color=up?(c.precioVentaUSD>c.tcgMarket?"#2e7d52":"#e53935"):"rgba(255,255,255,0.7)";
              const isSmall=vistaC==="S";
              return(
                <div key={c.id} onClick={guardLongPressClick(()=>{abrirDetalleInv(c.id,fichaListCarpeta);})}
                  style={{cursor:"pointer",borderRadius:isSmall?6:8,overflow:"hidden",border:"2px solid transparent",position:"relative"}}
                  {...bindLongPress(fotoHdDeFila(c),"inv:"+c.id,fichaListCarpeta.map(i=>"inv:"+i))}>
                  {(c.image||pidDeFila(c))
                    ?<FotoFB key={c.id+"|"+(pidDeFila(c)||"")} urls={urlsMiniDeFila(c)} alt={c.name} style={{width:"100%",display:"block"}}/>
                    :<div style={{aspectRatio:String(ratioDe(juego)),background:"#1a1a1a",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>🃏</div>
                  }
                  {(c.cantidad||1)>1&&<div style={{position:"absolute",top:2,left:2,background:"rgba(0,0,0,0.75)",borderRadius:4,padding:"1px 5px",fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#fff"}}>×{c.cantidad}</div>}
                  <div style={{background:"rgba(0,0,0,0.75)",padding:isSmall?"2px 3px":"4px 5px"}}>
                    <div style={{fontFamily:"'Caveat',cursive",fontSize:isSmall?13:15,fontWeight:700,color,textAlign:"center"}}>{carpetaView==="Price Watch"&&c.tcgMarket!=null?fmtUSD(c.tcgMarket):fmtUSD(c.precioVentaUSD)}</div>
                    {!isSmall&&(carpetaView==="Price Watch"
                      ?(c.precioObjetivo>0&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:(c.tcgMarket!=null&&c.tcgMarket<=c.precioObjetivo)?"#4caf80":"rgba(255,255,255,0.4)",textAlign:"center"}}>🎯 {fmtUSD(c.precioObjetivo)}</div>)
                      :(c.tcgMarket&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"rgba(255,255,255,0.4)",textAlign:"center"}}>{fmtUSD(c.tcgMarket)}</div>))}
                    {!isSmall&&precioViejo(c)&&<div style={{textAlign:"center"}}>{marcaViejo(c,9)}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        }
        <div style={{height:32}}/>
      </MarcoPoke>
    );
  }

  // ── MENÚ DE COLECCIONES ("Colecciones", antes tile de Dark) ────────────────────
  // Lista las colecciones automáticas (Dark + ilustradores + reglas Mega/Tera/Pikachu 30) con su avance
  // -- reemplaza el acceso directo que antes tenía Dark en el dashboard.
  // ── VISTA HISTORIAL DE SNAPSHOTS ─────────────────────────────────────────────
  if(view==="historial"){
    const h=calcularHistorial();
    const refs=h.entradas.map(e=>"inv:"+e.carta.id);
    const idxF=h.fechas.indexOf(h.fecha);
    const f={fontFamily:"'DM Sans',sans-serif"};
    const signo=n=>(n>0?"+":n<0?"−":"");
    const fmtPctH=n=>(n==null?"nuevo":`${signo(n)}${Math.abs(n).toFixed(1)}%`);
    const colorH=n=>(n==null?"#888":n>0?"#4caf80":n<0?"#e57373":"#888");
    return(
      <MarcoPoke scrollRef={mainRef}>
        {renderZoom()}
        {renderDetalleCarta()}
        {renderRevisionModal()}
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
          <button onClick={()=>setView("coleccion")} style={{background:"transparent",border:"none",fontSize:20,color:"#444",cursor:"pointer",padding:0}}>←</button>
          <div style={{flex:1,fontFamily:"'Caveat',cursive",fontSize:22,fontWeight:700,color:"#fff"}}>📊 historial de snapshots</div>
        </div>
        {/* una barra de tres selectores + dos controles segmentados: ocupan poco y se leen completos */}
        <div style={{display:"flex",gap:6,marginBottom:6}}>
          <select value={histGrupo} onChange={e=>setHistGrupo(e.target.value)} style={{...estiloSelector,flex:1.5}}>
            <option value="">todas las cartas</option>
            {h.grupos.some(g=>!NOMBRES_COLECCIONES.includes(g))&&<optgroup label="carpetas">{h.grupos.filter(g=>!NOMBRES_COLECCIONES.includes(g)).map(g=><option key={g} value={g}>{g}</option>)}</optgroup>}
            {h.grupos.some(g=>NOMBRES_COLECCIONES.includes(g))&&<optgroup label="colecciones">{h.grupos.filter(g=>NOMBRES_COLECCIONES.includes(g)).map(g=><option key={g} value={g}>{g}</option>)}</optgroup>}
          </select>
          <select value={histPeriodo} onChange={e=>setHistPeriodo(e.target.value)} style={estiloSelector}>
            {[["ultimo","último snapshot"],["7","7 días"],["30","30 días"],["90","90 días"]].map(([k,l])=><option key={k} value={k}>{l}</option>)}
          </select>
          <select value={histOrden} onChange={e=>setHistOrden(e.target.value)} style={estiloSelector}>
            {HIST_ORDENES.map(([k,l])=><option key={k} value={k}>⇅ {l}</option>)}
          </select>
        </div>
        <div style={{display:"flex",gap:6,marginBottom:6,alignItems:"center"}}>
          <div style={{flex:1}}><Segmentado items={[["todas","todas"],["suben","▲ suben"],["bajan","▼ bajan"],["nuevas","nuevas"]]} valor={histDir} onChange={setHistDir}/></div>
          <button data-t="hist-ocultar" onClick={()=>setHistOcultarAbierto(a=>!a)} style={{...estiloSelector,flex:"none",cursor:"pointer",color:h.ocultas?"#c9a227":"#aaa",borderColor:histOcultarAbierto?"#fff":undefined}}>🙈 {h.ocultas?`${h.ocultas} oculta${h.ocultas===1?"":"s"}`:"ocultar"}</button>
        </div>
        {histOcultarAbierto&&<div data-t="hist-ocultar-panel" style={{background:"#111",border:"1px solid #222",borderRadius:10,padding:"8px 10px",marginBottom:8}}>
          <div style={{...f,fontSize:10,color:"#777",marginBottom:6}}>Toca para ocultar o mostrar en el historial. Se recuerda en este dispositivo.</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
            {h.grupos.map(g=>{ const oc=histOcultos.includes(g); return <button key={g} data-grupo={g} data-oculto={oc?"1":"0"} onClick={()=>setHistOcultos(oc?histOcultos.filter(x=>x!==g):[...histOcultos,g])}
              style={{...f,fontSize:11,padding:"5px 10px",borderRadius:14,border:"1px solid "+(oc?"#5a4a1a":"#333"),background:oc?"#2a2410":"transparent",color:oc?"#c9a227":"#bbb",cursor:"pointer",textDecoration:oc?"line-through":"none"}}>{NOMBRES_COLECCIONES.includes(g)?"◆ ":""}{g}</button>; })}
          </div>
          {h.ocultas>0&&<button onClick={()=>setHistOcultos([])} style={{...f,fontSize:10,color:"#888",background:"transparent",border:"none",marginTop:8,cursor:"pointer",padding:0}}>mostrar todas</button>}
        </div>}
        <div style={{marginBottom:10}}><Segmentado items={[["todas","todas"],["tengo","tengo"],["faltan","me faltan"]]} valor={histTen} onChange={setHistTen}/></div>
        {!h.hayHistoria?(
          <div style={{...f,textAlign:"center",fontSize:12,color:"#555",padding:"30px 0"}}>todavía no hay snapshots de precios</div>
        ):(<>
          {/* resumen de lo filtrado en una línea: cuántas cartas y cómo cambió su valor */}
          <div style={{background:"#151515",borderRadius:10,padding:"8px 12px",marginBottom:8,display:"flex",alignItems:"baseline",gap:10,flexWrap:"wrap"}}>
            <span style={{...f,fontSize:10,color:"#777"}}>{h.resumen.n} carta{h.resumen.n===1?"":"s"}</span>
            {h.resumen.comparadas>0?<>
              <span style={{fontFamily:"'Caveat',cursive",fontSize:16,fontWeight:700,color:"#fff"}}>{fmtUSD(h.resumen.antes)} <span style={{color:"#555"}}>→</span> {fmtUSD(h.resumen.ahora)}</span>
              <span style={{marginLeft:"auto",...f,fontSize:12,fontWeight:700,color:colorH(h.resumen.delta)}}>{signo(h.resumen.delta)}{fmtUSD(Math.abs(h.resumen.delta))}{h.resumen.pct!=null?` (${fmtPctH(h.resumen.pct)})`:""}</span>
            </>:<span style={{...f,fontSize:11,color:"#555"}}>sin cartas con punto de comparación</span>}
          </div>
          {histPeriodo==="ultimo"&&h.fecha&&<div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
            <button onClick={()=>setHistorialFecha(h.fechas[idxF+1])} disabled={idxF>=h.fechas.length-1} style={{background:"transparent",border:"none",fontSize:15,color:"#888",cursor:idxF>=h.fechas.length-1?"default":"pointer",opacity:idxF>=h.fechas.length-1?0.3:1,padding:"0 6px"}}>◀</button>
            <span style={{flex:1,textAlign:"center",...f,fontSize:12,color:"#ccc"}}>{h.fecha}</span>
            <button onClick={()=>setHistorialFecha(h.fechas[idxF-1])} disabled={idxF<=0} style={{background:"transparent",border:"none",fontSize:15,color:"#888",cursor:idxF<=0?"default":"pointer",opacity:idxF<=0?0.3:1,padding:"0 6px"}}>▶</button>
          </div>}
          {h.entradas.length===0&&<div style={{...f,textAlign:"center",fontSize:12,color:"#555",padding:"24px 0"}}>ninguna carta cumple estos filtros</div>}
          {h.entradas.map((e,i)=>{
            const c=e.carta, ref="inv:"+c.id;
            const dUSD=e.prevMarket!=null?e.newMarket-e.prevMarket:null;
            const extra=e.prevMarket!=null?`${fmtUSD(e.prevMarket)} → ${fmtUSD(e.newMarket)}${dUSD!=null?` · ${signo(dUSD)}${fmtUSD(Math.abs(dUSD))}`:""} · ${fmtPctH(e.delta)}`:`primer snapshot · ${fmtUSD(e.newMarket)}`;
            return(
              <div key={c.id+"-"+i} onClick={()=>{setDarkDetailId(ref);setDarkDetailList(refs);}}
                style={{display:"flex",alignItems:"center",gap:10,padding:"9px 0",borderBottom:"1px solid rgba(255,255,255,0.07)",cursor:"pointer"}}>
                {(c.image||pidDeFila(c))&&<FotoFB key={c.id+"|"+(pidDeFila(c)||"")} urls={urlsMiniDeFila(c)} onClick={ev=>{ev.stopPropagation();const mapa={};h.entradas.forEach(x=>{const dd=x.prevMarket!=null?x.newMarket-x.prevMarket:null;mapa["inv:"+x.carta.id]=x.prevMarket!=null?`${fmtUSD(x.prevMarket)} → ${fmtUSD(x.newMarket)}${dd!=null?` · ${signo(dd)}${fmtUSD(Math.abs(dd))}`:""} · ${fmtPctH(x.delta)}`:`primer snapshot · ${fmtUSD(x.newMarket)}`;});setZoomImage(fotoHdDeFila(c));setZoomCardId(ref);setZoomList(refs);setZoomExtra(mapa);}}
                  style={{width:40,borderRadius:5,flexShrink:0}}/>}
                <div style={{flex:1,minWidth:0}}>
                  <div style={{...f,fontSize:13,color:"#fff",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{c.name}</div>
                  <div style={{...f,fontSize:10,color:"#666",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>#{c.number} · {etiquetaSet(c.set||c.setName)} · {carpetaDeInv(c)}</div>
                  <div style={{...f,fontSize:10,color:"#888",marginTop:2}}>{extra.split(" · ").slice(0,2).join(" · ")}</div>
                </div>
                <div style={{...f,fontSize:12,fontWeight:700,color:colorH(e.delta),flexShrink:0,width:62,textAlign:"right"}}>{fmtPctH(e.delta)}</div>
              </div>
            );
          })}
        </>)}
        <div style={{height:32}}/>
      </MarcoPoke>
    );
  }

  if(view==="colecciones_menu"){
    const nombres=["Dark Collection",...COLECCIONES_ILUSTRADOR.map(d=>d.carpeta)];
    const filas=nombres.map(nombre=>({nombre,esDark:nombre==="Dark Collection",...avancesColecciones.porColeccion[nombre]}));
    const tot=avancesColecciones.total;
    const mesActual=mesDe(hoy);
    return(
      <MarcoPoke scrollRef={mainRef}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
          <button onClick={()=>setView("coleccion")} style={{background:"transparent",border:"none",fontSize:20,color:"#444",cursor:"pointer",padding:0}}>←</button>
          <div style={{flex:1,fontFamily:"'Caveat',cursive",fontSize:22,fontWeight:700,color:"#fff"}}>🗂️ Colecciones</div>
          {tot.total>0&&<div style={{textAlign:"right"}}>
            <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#aac756"}}>{tot.conseguidas}/{tot.total}</div>
            <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#444"}}>{tot.pct}% completado</div>
          </div>}
        </div>
        {tot.total>0&&<div style={{height:3,background:"#1a1a1a",borderRadius:99,overflow:"hidden",marginBottom:12}}>
          <div style={{height:"100%",width:`${tot.conseguidas/tot.total*100}%`,background:"#2e7d52",borderRadius:99}}/>
        </div>}
        {tot.valorTotal>0&&<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"#151515",borderRadius:10,padding:"10px 14px",marginBottom:6}}>
          <div>
            <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"rgba(255,255,255,0.35)",letterSpacing:1,textTransform:"uppercase",marginBottom:2}}>valor conseguido / total</div>
            <div style={{fontFamily:"'Caveat',cursive",fontSize:17,fontWeight:700,color:"#fff"}}>{fmtUSD(tot.valorConseguido)} <span style={{color:"#555",fontSize:14}}>/ {fmtUSD(tot.valorTotal)}</span></div>
          </div>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:13,fontWeight:700,color:"#aac756"}}>{tot.pctValor}% del valor</div>
        </div>}
        <VariacionMes v={variacionMensual(histColecciones,TOTAL_COLECCIONES,mesActual)}/>
        {filas.map(({nombre,esDark,total,conseguidas,pct,valorTotal,valorConseguido})=>(
          <button key={nombre} onClick={()=>{setView("coleccion");setAutocolCarpeta(nombre);}}
            style={{display:"flex",alignItems:"center",gap:10,width:"100%",background:"#151515",border:"none",borderRadius:10,padding:"12px 14px",marginBottom:8,cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:20}}>{esDark?"⚫":(CARPETAS_ICONS[nombre]||"🎨")}</div>
            <div style={{flex:1,fontFamily:"'Caveat',cursive",fontSize:16,color:"#fff"}}>{nombre}</div>
            <div style={{textAlign:"right"}}>
              <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:total>0?"#aac756":"#555"}}>
                {total>0?`${conseguidas}/${total} · ${pct}%`:"escaneando…"}
              </div>
              {valorTotal>0&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#666",marginTop:2}}>{fmtUSD(valorConseguido)} / {fmtUSD(valorTotal)}</div>}
            </div>
          </button>
        ))}
        <div style={{height:32}}/>
      </MarcoPoke>
    );
  }

  // ── VISTA DE COLECCIÓN AUTOMÁTICA (Dark Collection + ilustradores) ──────────────
  // Generalizada (22-sep-2026) para no duplicar pantalla por cada carpeta
  // automática nueva — antes era exclusiva de Dark. mergeDarkWithInv/
  // toggleDark/DarkCard ya eran genéricas (operan sobre cardId, no sobre
  // "Dark Collection" como string), lo único que hacía falta era filtrar
  // el catálogo por carpeta y parametrizar título/loading/botón repoblar.
  if(autocolCarpeta){
    const cat=autocolCarpeta;
    const esDark=cat==="Dark Collection";
    const esMisc=String(cat).startsWith("misc:");
      const catMerged=(esMisc?misc.entradas:darkCat).filter(d=>(d.carpeta||"Dark Collection")===cat).map(mergeDarkWithInv);
    // Una sola entrada por carta en Dark, Mega, Tera y ACE SPEC (15-dic-2026): las impresiones de una misma carta se agrupan; el borde sigue rojo
    // hasta conseguir la última y la entrada muestra una impresión que aún no tienes. Valor, impresión y navegación siguen contando cada impresión.
    // En Dark cada variante cuenta: la entrada solo se pone verde con todas las variantes de todas sus impresiones, y una carta tuya sin variante asignada no la completa.
    let avanceDe=null;
    if(esDark){
      const filasPorRaiz=new Map();
      (inv||[]).forEach(r=>{ if(!r||r.estado==="vendida"||(r.juego||"pokemon")!=="pokemon"||carpetaDeInv(r)!==cat) return; const k=r.baseCardId||r.cardId; if(!filasPorRaiz.has(k)) filasPorRaiz.set(k,[]); filasPorRaiz.get(k).push(r); });
      avanceDe=d=>avanceVariantes(variantesMapa.get(d.cardId),filasPorRaiz.get(d.cardId),filaTiene);
    }
    const catEntradas=agrupaPorNombre(cat)?agruparImpresiones(catMerged,d=>getEstadoDark(d)==="conseguida",avanceDe):catMerged;
    const entradasPorSet={};
    catEntradas.forEach(d=>{const k=d.setId||d.setName||"Sin set"; (entradasPorSet[k]=entradasPorSet[k]||[]).push(d);});
    const conseguidas=catEntradas.filter(d=>getEstadoDark(d)==="conseguida").length;
    const total=catEntradas.length;
    // Valor $ de la colección completa vs. lo que ya tenemos (23-sep-2026,
    // a pedido de Cristopher: "no solo completación en porcentajes") --
    // usa tcgMarket actual de cada carta (viene de inv vía mergeDarkWithInv/
    // el fallback de snapshotInicial), no lo que costó conseguirla.
    const valorTotal=catMerged.reduce((s,d)=>s+(d.tcgMarket||0),0);
    const valorConseguido=catMerged.filter(d=>getEstadoDark(d)==="conseguida").reduce((s,d)=>s+(d.tcgMarket||0),0);
    // Filtro "sin precio" (23-sep-2026, a pedido de Cristopher: "revisar por
    // qué algunas cartas no consiguen precio") -- cuenta siempre sobre TODA
    // la carpeta (catMerged), independiente de si el filtro está prendido,
    // para que el contador del botón no cambie al activarlo.
    const sinPrecioCount=catMerged.filter(d=>d.tcgMarket==null).length;
    // Agrupado SIEMPRE sobre catMerged completo (no el filtrado) -- de acá
    // salen cardIdsOrdenados/faltantes, que alimentan tanto las flechas ‹›
    // del detalle como la lista de impresión. El filtro de "sin precio" no
    // debe achicar lo que se puede imprimir ni la navegación del detalle,
    // solo qué se ve dibujado en la grilla (setGroups, más abajo).
    const porSetFull={};
    catMerged.forEach(d=>{
      const k=d.setId||d.setName||"Sin set";
      if(!porSetFull[k]) porSetFull[k]={setName:d.setName||k,setId:d.setId||k,releaseDate:fechaSetISO(d.releaseDate),cards:[]};
      porSetFull[k].cards.push(d);
    });
    const setGroupsFull=Object.values(porSetFull).sort(compararSetsPorFecha(g=>g.releaseDate,(a,b)=>String(a.setName).localeCompare(String(b.setName))));
    const cardIdsOrdenados=setGroupsFull.flatMap(g=>g.cards.map(c=>c.cardId)); // orden real completo, para ‹› e impresión
    const mergedPorId=new Map(catMerged.map(d=>[d.cardId,d]));
      const faltantes=cardIdsOrdenados.map(id=>mergedPorId.get(id)).filter(d=>d&&getEstadoDark(d)!=="conseguida");
    // Grilla visible: respeta el filtro "sin precio" cuando está prendido.
    const qDk=normName(dkTexto);
    const catParaGrid=catEntradas.filter(d=>(!soloSinPrecio||d.tcgMarket==null)&&(!esMisc||!dkFamilia||d.familia===dkFamilia||(dkFamilia==="Fueron meta"&&d.fm))&&(!esMisc||!dkEstMeta||(d.fm&&d.fm.estado===dkEstMeta))&&(!esMisc||!dkCerca||(d.fm&&d.fm.sobreMin!=null&&d.fm.sobreMin<=0.15))&&(!esMisc||dkEnergias||!d.extra)&&(!esMisc||!dkSerie||seriesPP(d.varianteEtiqueta).includes(dkSerie))&&(!esMisc||!dkSoloEsp||d.familia==="Staples y meta"||!(/^(common|uncommon)$/i.test(String(d.rarity||""))||d.tcgcsvSub==="Reverse Holofoil"))
      &&(!qDk||(d.impresiones||[d]).some(x=>normName(`${x.name} ${x.number}`).includes(qDk)))
      &&(dkModo==="todas"||(dkModo==="tengo")===(getEstadoDark(d)==="conseguida"))
      &&(!dkSello||(d.impresiones||[d]).some(x=>selloIds.has(x.cardId))));
    const hayFiltroDk=!!qDk||dkModo!=="todas"||dkSello;
    const porSet={};
    catParaGrid.forEach(d=>{
      const k=d.setId||d.setName||"Sin set";
      if(!porSet[k]) porSet[k]={setName:d.setName||k,setId:d.setId||k,releaseDate:fechaSetISO(d.releaseDate),cards:[]};
      porSet[k].cards.push(d);
    });
    const setGroups=Object.values(porSet).sort(compararSetsPorFecha(g=>g.releaseDate,(a,b)=>String(a.setName).localeCompare(String(b.setName))));
    const totalVisibles=setGroups.reduce((n,g)=>n+g.cards.length,0), plegadoPorDefecto=abiertoPorDefecto(totalVisibles);   // pocas cartas: todo abierto; muchas: sets cerrados y se abren al tocar
    const setAbierto=id=>plegadoPorDefecto!==setsInvertidos.has(id);
    const alternarSet=id=>setSetsInvertidos(prev=>{const n=new Set(prev); if(n.has(id)) n.delete(id); else n.add(id); return n;});
    const vistaD=normVista(darkView), {cols:gridCols,gap:gapD}=gridDe(darkView);
    const catLoading=allSetsLoading;
    const serieCol=serieColeccion(histColecciones,cat);
    const vmCol=variacionMensual(histColecciones,cat,mesDe(hoy));

    return(
      <MarcoPoke scrollRef={mainRef}>
        {renderZoom()}
        {renderDarkPriceModal()}
        {renderDetalleCarta()}
        {renderRevisionModal()}

        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
          <button onClick={()=>{setAutocolCarpeta(null);}} style={{background:"transparent",border:"none",fontSize:20,color:"#444",cursor:"pointer",padding:0}}>←</button>
          <div style={{flex:1}}>
            <div style={{fontFamily:"'Caveat',cursive",fontSize:22,fontWeight:700,color:"#fff"}}>{esDark?"⚫ Dark Collection":esMisc?"🎯 Price Watch":`${CARPETAS_ICONS[cat]||"🎨"} ${cat}`}</div>
          </div>
        </div>
        {/* Tarjeta de la colección en dos mitades (nov-2026): izquierda = detalles de la completación (conteo, %, barra y
            valor conseguido/total); derecha = opciones (🖨️ imprimir con hoja, 🔍 sin precio con la cantidad, 📈 variación
            mensual que despliega el historial debajo). Cada chip aparece solo si tiene algo que ofrecer; sin chips, la
            mitad izquierda ocupa toda la tarjeta. El contador de "sin precio" cuenta siempre sobre la carpeta completa. */}
        {(total>0||catMerged.length>0||sinPrecioCount>0||serieCol.length>0)&&(()=>{
          const hayOpciones=catMerged.length>0||sinPrecioCount>0||serieCol.length>0;
          return(
            <div style={{display:"flex",alignItems:"stretch",gap:12,background:"#151515",borderRadius:10,padding:"10px 14px",marginBottom:(histColAbierto&&serieCol.length>0)?6:10}}>
              <div style={{flex:1,minWidth:0}}>
                {esMisc&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,color:"#888"}}>{total} prints · solo informativo</div>}
                {total>0&&!esMisc&&<>
                  <div style={{display:"flex",alignItems:"baseline",gap:6}}>
                    <span style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#aac756"}}>{conseguidas}/{total}</span>
                    <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,color:"#888"}}>{Math.round(conseguidas/total*100)}%</span>
                  </div>
                  <div style={{height:3,background:"#1f1f1f",borderRadius:99,overflow:"hidden",margin:"4px 0 6px"}}>
                    <div style={{height:"100%",width:`${conseguidas/total*100}%`,background:"#2e7d52",borderRadius:99}}/>
                  </div>
                </>}
                {valorTotal>0&&!esMisc&&<div style={{display:"flex",alignItems:"baseline",gap:6,flexWrap:"wrap"}}>
                  <span style={{fontFamily:"'Caveat',cursive",fontSize:15,fontWeight:700,color:"#fff"}}>{fmtUSD(valorConseguido)} <span style={{color:"#555",fontSize:13}}>/ {fmtUSD(valorTotal)}</span></span>
                  <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#aac756"}}>{Math.round(valorConseguido/valorTotal*100)}% del valor</span>
                </div>}
              </div>
              {hayOpciones&&<>
                <div style={{width:1,background:"#222",flex:"none"}}/>
                <div style={{flex:1,minWidth:0,display:"flex",flexWrap:"wrap",gap:6,alignContent:"center",justifyContent:"center"}}>
                  {selloIds.size>0&&<ChipHerramienta activo={dkSello} onClick={()=>setDkSello(v=>!v)} title="solo cartas con variante de sello (liga, prerelease, campeonato…)">🏅 {selloIds.size}</ChipHerramienta>}
                  {catMerged.length>0&&<ChipHerramienta activo={dkPanel||hayFiltroDk} onClick={()=>setDkPanel(v=>!v)} title="buscar y filtrar">🔎</ChipHerramienta>}
                  {!esMisc&&catMerged.length>0&&<ChipHerramienta onClick={()=>setHojaImprimir(true)} title="imprimir placeholders">🖨️</ChipHerramienta>}
                  {sinPrecioCount>0&&<ChipHerramienta activo={soloSinPrecio} onClick={()=>setSoloSinPrecio(v=>!v)} title={soloSinPrecio?"mostrando solo sin precio":"filtrar sin precio"}>{soloSinPrecio?"✕":"🔍"} {sinPrecioCount}</ChipHerramienta>}
                  {serieCol.length>0&&<ChipHerramienta activo={histColAbierto} onClick={()=>setHistColAbierto(v=>!v)} title="historial mensual">
                    📈{vmCol&&vmCol.pct!=null&&<span style={{color:colorDelta(vmCol.delta),fontWeight:700}}> {vmCol.delta>0?"▲":vmCol.delta<0?"▼":"■"}{Math.abs(vmCol.pct)}%</span>}
                  </ChipHerramienta>}
                </div>
              </>}
            </div>
          );
        })()}
        {esMisc&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
          {[null,...FAMILIAS].map(fa=><ChipHerramienta key={fa||"todas"} activo={dkFamilia===fa} onClick={()=>{setDkFamilia(fa);if(fa!=="Prize Pack")setDkSerie(null);if(fa!=="Fueron meta"){setDkEstMeta(null);setDkCerca(false);}}}>{fa||"Todas"}</ChipHerramienta>)}
          <ChipHerramienta activo={dkEnergias} onClick={()=>setDkEnergias(v=>!v)} title="Muestra las energías y las Code Cards, ocultas de entrada">Energías y códigos</ChipHerramienta>
          <ChipHerramienta activo={dkSoloEsp} onClick={()=>setDkSoloEsp(v=>!v)} title="Oculta las cartas Common y Uncommon y las Reverse Holofoil de la distribución oficial">Sin comunes ni reverse</ChipHerramienta>
        </div>}
        {esMisc&&dkFamilia==="Fueron meta"&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
          {[[null,"Todas"],["rotada","Rotadas"],["fuera","Legales fuera del meta"],["vigente","En meta"]].map(([k,l])=><ChipHerramienta key={l} activo={dkEstMeta===k} onClick={()=>setDkEstMeta(k)}>{l}</ChipHerramienta>)}
          <ChipHerramienta activo={dkCerca} onClick={()=>setDkCerca(v=>!v)} title="Variantes cuyo precio está a un 15% o menos de su mínimo desde febrero de 2024">Cerca del mínimo</ChipHerramienta>
        </div>}
        {esMisc&&dkFamilia==="Prize Pack"&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
          {[null,1,2,3,4,5,6,7,8,9].map(n=><ChipHerramienta key={n||"todas"} activo={dkSerie===n} onClick={()=>setDkSerie(n)}>{n?`Serie ${n}`:"Todas las series"}</ChipHerramienta>)}
        </div>}
        {dkPanel&&<div data-t="dk-panel" style={{background:"#151515",borderRadius:10,padding:"8px 12px",marginBottom:10,display:"flex",flexDirection:"column",gap:8}}>
          <input value={dkTextoIn} onChange={e=>setDkTextoIn(e.target.value)} placeholder="nombre o número" style={{width:"100%",background:"#111",border:"1px dashed #444",borderRadius:8,padding:"7px 10px",fontSize:14,color:"#fff",fontFamily:"'DM Sans',sans-serif",outline:"none",boxSizing:"border-box"}}/>
          <div style={{display:"flex",gap:6}}>
            {!esMisc&&[["todas","todas"],["faltan","me faltan"],["tengo","las tengo"]].map(([k,l])=>(
              <button key={k} onClick={()=>setDkModo(k)} style={{flex:1,fontFamily:"'DM Sans',sans-serif",fontSize:11,padding:"5px 4px",borderRadius:8,border:"1px dashed "+(dkModo===k?"#fff":"#444"),background:dkModo===k?"#fff":"transparent",color:dkModo===k?"#111":"#999",cursor:"pointer"}}>{l}</button>))}
          </div>
          {hayFiltroDk&&<button onClick={()=>{setDkTexto("");setDkTextoIn("");setDkModo("todas");setDkSello(false);}} style={{alignSelf:"flex-start",background:"transparent",border:"none",color:"#888",fontFamily:"'DM Sans',sans-serif",fontSize:10,cursor:"pointer",padding:0}}>✕ quitar filtros</button>}
        </div>}
        {histColAbierto&&serieCol.length>0&&<div style={{background:"#151515",borderRadius:10,padding:"8px 14px",marginBottom:10}}>
          {vmCol&&<VariacionMes v={vmCol}/>}
          <HistorialMensual serie={serieCol}/>
        </div>}
        {hojaImprimir&&<div onClick={()=>setHojaImprimir(false)} style={{position:"fixed",inset:0,zIndex:500,background:"rgba(0,0,0,0.55)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
          <div onClick={e=>e.stopPropagation()} style={{position:"relative",width:"min(96vw,420px)",background:"#111",borderRadius:"16px 16px 0 0",padding:"18px 18px 28px",boxSizing:"border-box"}}>
            <BotonCerrar onClick={()=>setHojaImprimir(false)}/>
            <div style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:"#fff"}}>🖨️ imprimir placeholders</div>
            <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#666",margin:"2px 0 12px"}}>papel 19×25 · 6 por hoja</div>
            <button onClick={()=>{setHojaImprimir(false);imprimirPlaceholders(catMerged,cat,"todas");}}
              style={{width:"100%",background:"transparent",border:"1px solid #333",borderRadius:10,padding:"12px",marginBottom:8,fontFamily:"'DM Sans',sans-serif",fontSize:13,color:"#ddd",cursor:"pointer"}}>
              todas las {catMerged.length}
            </button>
            {faltantes.length>0&&<button onClick={()=>{setHojaImprimir(false);imprimirPlaceholders(faltantes,cat,"faltantes");}}
              style={{width:"100%",background:"transparent",border:"1px solid #333",borderRadius:10,padding:"12px",fontFamily:"'DM Sans',sans-serif",fontSize:13,color:"#ddd",cursor:"pointer"}}>
              {faltantes.length} faltante{faltantes.length===1?"":"s"}
            </button>}
          </div>
        </div>}
        <div style={{display:"flex",gap:6,marginBottom:10,alignItems:"center",flexWrap:"wrap"}}>
          {VISTAS.map(v=>(
            <button key={v} data-view={v} onClick={()=>setDarkView(v)}
              style={{padding:"6px 10px",background:normVista(darkView)===v?"#fff":"transparent",color:normVista(darkView)===v?"#111":"#555",
                border:"1px solid",borderColor:normVista(darkView)===v?"#fff":"#333",borderRadius:8,cursor:"pointer",fontSize:13}}>
              {v==="lista"?"≡":v}
            </button>
          ))}
          {esDark&&<button onClick={()=>{if(window.confirm("¿Repoblar catálogo Dark? Se conserva tu progreso (conseguidas, precios, notas)."))repoblarDark();}}
            style={{marginLeft:"auto",background:"transparent",border:"1px dashed #333",borderRadius:8,padding:"5px 10px",cursor:"pointer",fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#444"}}>
            {repoblando?"repoblando...":"🔄 repoblar"}
          </button>}
        </div>
        {resyncStatus==="running"&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#444",marginBottom:8}}>resincronizando sets trackeados en segundo plano…</div>}


        {catLoading&&<PokeLoader active/>}
        {!catLoading&&total===0&&<div style={{textAlign:"center",padding:"32px 0"}}>
          <div style={{fontFamily:"'Caveat',cursive",fontSize:16,color:"#333",marginBottom:6}}>{esDark?"cargando cartas dark...":`buscando cartas de ${cat} en ~200 sets, puede tardar unos minutos...`}</div>
        </div>}
        {!catLoading&&total>0&&setGroups.length===0&&<div style={{textAlign:"center",padding:"32px 0"}}>
          <div style={{fontFamily:"'Caveat',cursive",fontSize:16,color:"#333"}}>{hayFiltroDk||soloSinPrecio?"ninguna carta coincide con el filtro":"cargando catálogo..."}</div>
        </div>}
        {setGroups.map(({setName,setId,cards,releaseDate})=>{
          // Avance del set sobre TODAS sus cartas (no sobre las visibles con el filtro "sin precio"), con valor (issue #40).
          const rs=resumenAvance(entradasPorSet[setId]||porSetFull[setId]?.cards||cards,c=>getEstadoDark(c)==="conseguida");
          // Diagnóstico holo/estándar (cambio 7): si hay más objetos de carta
          // que números de colección únicos, pokemontcg.io está modelando el
          // holo como una entrada separada — ya está cubierta por el fetch
          // normal del set, esto es solo informativo para confirmarlo.
          const numerosUnicos=new Set(cards.map(c=>c.number)).size;
          const hayVariantes=!esMisc&&cards.length>numerosUnicos;
          const cartasVis=esMisc?cards.slice(0,miscLimite[setId]||60):cards;
          return(
            <div key={setId} data-t="set" style={{marginBottom:setAbierto(setId)?20:10}}>
              <div data-t="set-cab" onClick={()=>alternarSet(setId)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6,gap:6,cursor:"pointer"}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontFamily:"'Caveat',cursive",fontSize:17,fontWeight:700,color:"#fff",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}><span style={{fontFamily:"'DM Sans',sans-serif",color:"#555",fontSize:11}}>{setAbierto(setId)?"▾":"▸"} </span>{setName}</div>
                  <div data-t="set-fecha" style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#666",marginLeft:15}}>{fmtFechaSet(releaseDate)}</div>
                </div>
                {hayVariantes&&<span title={`${cards.length} cartas · ${numerosUnicos} números únicos — hay variantes holo/estándar como entradas separadas`}
                  style={{fontFamily:"'DM Sans',sans-serif",fontSize:8,color:"#5c9cff",background:"rgba(92,156,255,0.12)",borderRadius:6,padding:"1px 5px",flexShrink:0}}>2 var.</span>}
                <div style={{textAlign:"right",flexShrink:0}}>
                  {!esMisc&&rs.total>0&&rs.conseguidas===rs.total&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,fontWeight:700,color:"#d4af37"}}>¡completada!</div>}
                  <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#666",marginTop:1}}>{esMisc?`${rs.total} prints`:<>{rs.conseguidas}/{rs.total}{rs.valorTotal>0?` · ${fmtUSD(rs.valorConseguido)} / ${fmtUSD(rs.valorTotal)}`:""}</>}</div>
                </div>
              </div>
              {!esMisc&&<BarraSet conseguidas={rs.conseguidas} total={rs.total}/>}
              {setAbierto(setId)&&(vistaD==="lista"
                ?<div>{cartasVis.map(d=><DarkCard key={d.cardId} d={d} list={cards.map(c=>c.cardId)}/>)}</div>
                :<><div style={{display:"grid",gridTemplateColumns:gridCols,gap:gapD}}>
                  {cartasVis.map(d=><DarkCard key={d.cardId} d={d} list={cards.map(c=>c.cardId)}/>)}
                </div>
                {esMisc&&cartasVis.length<cards.length&&<button onClick={()=>setMiscLimite(m=>({...m,[setId]:(m[setId]||60)+120}))} style={{width:"100%",marginTop:8,background:"#151515",border:"1px solid #2a2a2a",borderRadius:10,color:"#aaa",padding:"10px",fontFamily:"'DM Sans',sans-serif",cursor:"pointer"}}>Mostrar más ({cards.length-cartasVis.length})</button>}</>)
              }
            </div>
          );
        })}
        <div style={{height:40}}/>
      </MarcoPoke>
    );
  }

  // ── VISTA COLECCIÓN (principal) ───────────────────────────────────────────────
  const mesActual=new Date().toISOString().slice(0,7);
  const vendMes=vendidas.filter(c=>(c.fechaVenta||"").startsWith(mesActual));
  const ganMes=vendMes.reduce((s,c)=>s+((c.precioVendidoUSD||0)-(c.costoUSD||0)),0);

  return(
    <MarcoPoke scrollRef={mainRef}>
      {esPoke&&!apiKey&&<button onClick={()=>setAvisoAbierto(a=>a==="api"?null:"api")} style={{width:"100%",display:"flex",justifyContent:"space-between",background:"#1a1a1a",border:"1px solid #333",borderRadius:10,padding:"8px 12px",marginBottom:8,color:"#bbb",fontFamily:"'DM Sans',sans-serif",fontSize:12,cursor:"pointer"}}><span>⚠️ falta la API key de precios</span><span>{avisoAbierto==="api"?"▲":"▼"}</span></button>}
      {esPoke&&!apiKey&&avisoAbierto==="api"&&(
        <div style={{background:"#1a1a1a",border:"1px solid #333",borderRadius:12,padding:"12px 14px",marginBottom:12}}>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,color:"#bbb",marginBottom:8}}>
            Sin API key de tcgpricelookup.com — los precios en vivo no van a actualizar (lo guardado sigue disponible). Se pide una sola vez, queda en este dispositivo.
          </div>
          <div style={{display:"flex",gap:8}}>
            <input value={apiKeyInput} onChange={e=>setApiKeyInput(e.target.value)} placeholder="API key"
              style={{flex:1,background:"#000",border:"1px solid #333",borderRadius:8,padding:"8px 10px",color:"#fff",fontFamily:"'DM Sans',sans-serif",fontSize:13}}/>
            <button onClick={()=>{ if(apiKeyInput.trim()){ saveApiKey(apiKeyInput.trim()); setApiKeyInput(""); } }}
              style={{background:"#aac756",border:"none",borderRadius:8,padding:"8px 14px",fontFamily:"'DM Sans',sans-serif",fontSize:13,fontWeight:700,color:"#111"}}>
              Guardar
            </button>
          </div>
        </div>
      )}
      {false&&(
        <button onClick={abrirRevisionCola}
          style={{width:"100%",background:"#111",border:"1px solid #aac756",borderRadius:12,padding:"12px 14px",marginBottom:12,fontFamily:"'DM Sans',sans-serif",fontSize:13,fontWeight:700,color:"#aac756",cursor:"pointer",textAlign:"left"}}>
          🧭 revisar cartas sin precio ({colaSinPrecio(inv).length})
        </button>
      )}
      {!pokecriptoConectado&&<button onClick={()=>setAvisoAbierto(a=>a==="bot"?null:"bot")} style={{width:"100%",display:"flex",justifyContent:"space-between",background:"#1a1a1a",border:"1px solid #333",borderRadius:10,padding:"8px 12px",marginBottom:8,color:"#bbb",fontFamily:"'DM Sans',sans-serif",fontSize:12,cursor:"pointer"}}><span>⚠️ bot de precios sin conectar</span><span>{avisoAbierto==="bot"?"▲":"▼"}</span></button>}
      {!pokecriptoConectado&&avisoAbierto==="bot"&&(
        <div style={{background:"#1a1a1a",border:"1px solid #333",borderRadius:12,padding:"12px 14px",marginBottom:12}}>
          <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,color:"#bbb",marginBottom:8}}>
            Sin conectar con el bot de precios — los snapshots automáticos diarios no van a llegar hasta que conectes este dispositivo una vez.
          </div>
          <button onClick={conectarPokecripto}
            style={{background:"#aac756",border:"none",borderRadius:8,padding:"8px 14px",fontFamily:"'DM Sans',sans-serif",fontSize:13,fontWeight:700,color:"#111",cursor:"pointer"}}>
            🔗 conectar con el bot de precios
          </button>
          {pokecriptoSyncMsg&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#aac756",marginTop:6}}>{pokecriptoSyncMsg}</div>}
        </div>
      )}
      {renderZoom()}
      {renderDarkPriceModal()}
      {renderDetalleCarta()}
      {renderRevisionModal()}
      {/* Header métricas */}
      <div style={{background:"#111",borderRadius:12,padding:"14px 16px",marginBottom:12,cursor:"pointer"}} onClick={()=>{}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
          {[
            {label:"inventario",  val:fmtUSD(valorEstim),    sub:`${activas.length} cartas`},
            {label:"ganancia mes",val:fmtUSD(ganMes),        sub:`${vendMes.length} vendidas`,color:ganMes>=0?"#aac756":"#e53935"},
          ].map(({label,val,sub,color},i)=>(
            <div key={label} style={{textAlign:i===0?"left":"right"}}>
              <div style={{fontFamily:"'Caveat',cursive",fontSize:24,fontWeight:700,color:color||"#fff",lineHeight:1}}>{val}</div>
              <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"rgba(255,255,255,0.35)",letterSpacing:1,textTransform:"uppercase",marginTop:3}}>{label}</div>
              <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"rgba(255,255,255,0.25)",marginTop:2}}>{sub}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Entrada al historial de snapshots (nov-2026): la lista pasó a su propia vista con filtros. */}
      {(()=>{
        let ultima=null, n=0;
        for(const c of inv){ for(const hh of (c.priceHistory||[])){ if(hh.market!=null&&(!ultima||hh.date>ultima)) ultima=hh.date; } }
        if(!ultima) return null;
        for(const c of inv){ if((c.priceHistory||[]).some(hh=>hh.market!=null&&hh.date===ultima)) n++; }
        return(
          <div onClick={()=>setView("historial")} style={{display:"flex",alignItems:"center",gap:6,padding:"8px 12px",background:"#151515",borderRadius:8,marginBottom:8,cursor:"pointer"}}>
            <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#888",letterSpacing:1,flex:1}}>📊 historial de snapshots -- {n} carta{n===1?"":"s"} el {ultima}</span>
            <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,color:"#666"}}>›</span>
          </div>
        );
      })()}

      {!esPoke&&alertasWatch.length>0&&(   // el aviso de «precio objetivo» era del Price Watch viejo; en Pokémon ya no existe
        <div onClick={()=>setCarpetaView("Price Watch")} style={{background:"#12301f",border:"1px solid #2e7d52",borderRadius:10,padding:"9px 12px",marginBottom:10,cursor:"pointer",fontFamily:"'DM Sans',sans-serif",fontSize:12,color:"#8fe0a8"}}>
          🎯 {alertasWatch.length} en tu precio objetivo: {alertasWatch.slice(0,3).map(c=>`${c.name} ${fmtUSD(c.tcgMarket)}`).join(" · ")}{alertasWatch.length>3?" …":""}
        </div>
      )}
      {/* Iconos de carpetas hardcodeadas */}
      <div style={{display:"flex",gap:8,marginBottom:14}}>
        {[FIJA1,"Staples & Meta","Colecciones","Price Watch"].map(cat=>{
          const n=cat==="Colecciones"?0:inv.filter(c=>c.carpeta===cat).length;
          return(
            <button key={cat} onClick={()=>cat==="Colecciones"?setView("colecciones_menu"):setCarpetaView(cat==="Price Watch"&&esPoke?"Misceláneos":cat)}
              style={{flex:1,background:"#1a1a1a",border:"none",borderRadius:10,padding:"10px 8px",cursor:"pointer",textAlign:"center"}}>
              <div style={{fontSize:20,marginBottom:4}}>{cat==="Colecciones"?"🗂️":CARPETAS_ICONS[cat]}</div>
              <div style={{fontFamily:"'Caveat',cursive",fontSize:13,color:"#fff",lineHeight:1.2}}>{cat}</div>
              <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"rgba(255,255,255,0.35)",marginTop:3}}>
                {cat==="Price Watch"&&esPoke?"distribución oficial":cat==="Colecciones"?(esPoke?`${1+COLECCIONES_ILUSTRADOR.length} en curso`:"explorar"):`${n} cartas${cat==="Price Watch"&&alertasWatch.length?` · 🎯 ${alertasWatch.length}`:""}`}
              </div>
            </button>
          );
        })}
      </div>

      {/* Botones agregar + carpeta */}
      <div style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap",alignItems:"center"}}>
        <button onClick={()=>{setView("buscar");setResults([]);setQuery("");}}
          style={{background:"#111",border:"none",borderRadius:20,padding:"7px 16px",fontFamily:"'Caveat',cursive",fontSize:15,color:"#fff",cursor:"pointer",flexShrink:0}}>+ agregar</button>
        {showAddCarpeta
          ?<div style={{display:"flex",gap:4,alignItems:"center"}}>
            <input autoFocus value={newCarpeta} onChange={e=>setNewCarpeta(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")addCarpeta();if(e.key==="Escape")setShowAddCarpeta(false);}}
              placeholder="nombre..." style={{border:"1px dashed #ccc",borderRadius:6,padding:"4px 8px",fontSize:12,fontFamily:"'DM Sans',sans-serif",outline:"none",width:100,color:"#111"}}/>
            <button onClick={addCarpeta} style={{background:"#111",color:"#fff",border:"none",borderRadius:6,padding:"4px 8px",cursor:"pointer",fontSize:11}}>+</button>
            <button onClick={()=>setShowAddCarpeta(false)} style={{background:"transparent",border:"none",color:"#bbb",cursor:"pointer",fontSize:14}}>×</button>
          </div>
          :<button onClick={()=>setShowAddCarpeta(true)} style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#bbb",background:"transparent",border:"1px dashed #eee",borderRadius:12,padding:"4px 10px",cursor:"pointer"}}>+ carpeta</button>
        }
      </div>

      {/* Búsqueda por chips (26-sep-2026, a pedido de Cristopher) — colapsada
          por defecto para que toda la vista entre en pantalla sin scroll; el
          ícono despliega modo + chips. Dark Collection + las 8 colecciones de
          ilustrador SÍ están en los chips de carpeta (corrección 27-sep-2026:
          habían quedado afuera por error, la exclusión del 22-sep era para
          el filtro single-select viejo, no para esto -- ahora viven acá y
          NO en el filtro del historial de snapshots, que las tenía al
          revés). */}
      <div style={{marginBottom:10}}>
        <button onClick={()=>setFiltrosAbiertos(v=>!v)}
          style={{display:"flex",alignItems:"center",gap:6,background:"transparent",border:"1px dashed #ddd",borderRadius:12,padding:"5px 12px",cursor:"pointer",fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#888"}}>
          🔍 {(chipCarpetas.size+chipEstado.size)>0?`${chipCarpetas.size+chipEstado.size} filtro(s) · ${searchMode}`:"buscar / filtrar"}
          <span style={{marginLeft:4,fontSize:9}}>{filtrosAbiertos?"▲":"▼"}</span>
        </button>
        {filtrosAbiertos&&(
          <div style={{marginTop:8}}>
            <div style={{display:"flex",gap:4,marginBottom:8}}>
              {[["mostrar","mostrar"],["descartar","descartar"]].map(([k,l])=>(
                <button key={k} onClick={()=>setSearchMode(k)}
                  style={{flex:1,fontFamily:"'DM Sans',sans-serif",fontSize:11,padding:"6px 10px",borderRadius:8,border:"1px solid",cursor:"pointer",
                    background:searchMode===k?"#111":"transparent",color:searchMode===k?"#fff":"#888",borderColor:searchMode===k?"#111":"#ddd"}}>
                  {l}
                </button>
              ))}
            </div>
            <div style={{display:"flex",gap:4,marginBottom:8,flexWrap:"wrap"}}>
              {[["inventariada","● inventariada"],["no_inventariada","○ no inventariada"]].map(([k,l])=>(
                <button key={k} onClick={()=>toggleChip(chipEstado,setChipEstado,k)}
                  style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,padding:"4px 10px",borderRadius:12,border:"1px dashed",cursor:"pointer",flexShrink:0,
                    background:chipEstado.has(k)?"#111":"transparent",color:chipEstado.has(k)?"#fff":"#aaa",borderColor:chipEstado.has(k)?"#111":"#ddd"}}>
                  {l}
                </button>
              ))}
            </div>
            <div style={{display:"flex",gap:4,marginBottom:4,overflowX:"auto",paddingBottom:2}}>
              {[...new Set([...cats,"Dark Collection",...COLECCIONES_ILUSTRADOR.map(d=>d.carpeta)])].map(c=>(
                <button key={c} onClick={()=>toggleChip(chipCarpetas,setChipCarpetas,c)}
                  style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,padding:"4px 10px",borderRadius:12,border:"1px dashed",cursor:"pointer",flexShrink:0,
                    background:chipCarpetas.has(c)?"#111":"transparent",color:chipCarpetas.has(c)?"#fff":"#aaa",borderColor:chipCarpetas.has(c)?"#111":"#ddd"}}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>


      {/* Ordenamiento + toggle visualización */}
      <div style={{display:"flex",gap:4,marginBottom:12,alignItems:"center"}}>
        {[["fecha","↓fecha"],["nombre","A-Z"],["precio","$"],["sin_precio","sin $"]].map(([k,l])=>(
          <button key={k} onClick={()=>toggleSort(k)}
            style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,padding:"3px 8px",borderRadius:6,border:"1px dashed",cursor:"pointer",flexShrink:0,
              background:sortBy===k?"#111":"transparent",color:sortBy===k?"#fff":"#bbb",borderColor:sortBy===k?"#bbb":"#eee"}}>
            {sortBy===k?(sortAsc?l+"↑":l+"↓"):l}
          </button>
        ))}
        <div style={{marginLeft:"auto",display:"flex",gap:3}}>
          {[["lista","☰"],["columnas","▤"],["grid","⠿"]].map(([v,l])=>(
            <button key={v} onClick={()=>setPoolView(v)}
              style={{width:28,height:26,borderRadius:6,border:"1px dashed",background:poolView===v?"#111":"transparent",color:poolView===v?"#fff":"#bbb",borderColor:poolView===v?"#111":"#eee",cursor:"pointer",fontSize:13,display:"flex",alignItems:"center",justifyContent:"center"}}>
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Pool de cartas */}
      {filtradas.length===0&&(
        <div style={{padding:"40px 0",textAlign:"center"}}>
          <div style={{fontFamily:"'Caveat',cursive",fontSize:18,color:"#ccc"}}>
            {inv.length===0?"colección vacía":(searchMode==="mostrar"&&chipCarpetas.size+chipEstado.size===0?"elegí un filtro arriba para buscar":"sin cartas en esta vista")}
          </div>
        </div>
      )}

      {poolView==="lista"&&<div>
        {filtradas.map(carta=>{
          const est=ESTADOS[carta.estado]||ESTADOS.sin_publicar;
          const hist=historialConMensual(carta);
          const metrics=computeHistMetrics(hist,"todo");
          const colorVenta=carta.tcgMarket&&carta.precioVentaUSD?(carta.precioVentaUSD>carta.tcgMarket?"#2e7d52":"#e53935"):null;
          // Variación total desde el primer snapshot hasta el más reciente —
          // neto después de subas y bajas, no la suma de cada movimiento.
          const varTotal = hist.length>=2 && hist[0].market>0
            ? ((hist[hist.length-1].market-hist[0].market)/hist[0].market*100) : null;
          return(
            <div key={carta.id} onClick={guardLongPressClick(()=>{abrirDetalleInv(carta.id,filtradas.map(x=>x.id));})}
              style={{display:"flex",gap:10,padding:"12px 0",borderBottom:"1px solid #f0f0f0",cursor:"pointer",alignItems:"flex-start"}}>
              <div style={{position:"relative",flexShrink:0}} {...bindLongPress(fotoHdDeFila(carta),"inv:"+carta.id,filtradas.map(x=>"inv:"+x.id))}>
                {(carta.image||pidDeFila(carta))
                  ?<FotoFB key={carta.id+"|"+(pidDeFila(carta)||"")} urls={urlsMiniDeFila(carta)} alt={carta.name} style={{width:52,borderRadius:6,boxShadow:"0 1px 6px rgba(0,0,0,0.1)"}}/>
                  :<div style={{width:52,height:72,borderRadius:6,background:"#f0f0f0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>🃏</div>
                }
                {carta.isDark&&<span style={{position:"absolute",top:-3,right:-3,fontSize:10}}>⚫</span>}
                {carta.estado==="hunting"&&<span style={{position:"absolute",top:-3,left:-3,fontSize:12}}>🗡️</span>}
                {(carta.cantidad||1)>1&&<div style={{position:"absolute",bottom:2,left:2,background:"rgba(0,0,0,0.7)",borderRadius:4,padding:"1px 4px",fontFamily:"'DM Sans',sans-serif",fontSize:8,color:"#fff"}}>×{carta.cantidad}</div>}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:"flex",alignItems:"flex-start",gap:6,marginBottom:2}}>
                  <div style={{fontFamily:"'Caveat',cursive",fontSize:17,fontWeight:700,color:"#111",lineHeight:1.2,flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{carta.name}</div>
                  <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,background:est.bg,color:est.color,borderRadius:10,padding:"2px 7px",fontWeight:600,flexShrink:0,marginTop:2}}>{est.label}</span>
                </div>
                <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,color:"#aaa",marginBottom:6}}>{carta.carpeta} · {etiquetaSet(carta.set)} · {carta.condicion}</div>
                <div style={{display:"flex",alignItems:"baseline",gap:8,flexWrap:"wrap"}}>
                  <span style={{fontFamily:"'Caveat',cursive",fontSize:20,fontWeight:700,color:colorVenta||"#111"}}>{fmtUSD(carta.precioVentaUSD)}</span>
                  {carta.tcgMarket&&<span style={{fontFamily:"'DM Sans',sans-serif",fontSize:11,color:"#bbb"}}>{fmtUSD(carta.tcgMarket)} TCG</span>}
                  {varTotal!==null&&<span style={{fontFamily:"'DM Sans',sans-serif",fontSize:10,fontWeight:700,color:varTotal>=0?"#2e7d52":"#e53935",background:varTotal>=0?"#e8f5e9":"#fdecea",borderRadius:8,padding:"1px 6px"}}>
                    {varTotal>=0?"↑":"↓"} {Math.abs(varTotal).toFixed(1)}%
                  </span>}
                </div>
                {metrics.ath&&<div style={{display:"flex",gap:8,marginTop:4}}>
                  <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#2e7d52"}}>▲ {fmtUSD(metrics.ath)} {fmtDateShort(metrics.athDate)}</span>
                  <span style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#e53935"}}>▼ {fmtUSD(metrics.atl)} {fmtDateShort(metrics.atlDate)}</span>
                </div>}
              </div>
              <span style={{color:"#ddd",fontSize:14,alignSelf:"center",flexShrink:0}}>›</span>
            </div>
          );
        })}
      </div>}
      {/* Modo "columnas" (cambio 8) — imagen + texto compacto en 2 columnas,
          resuelve el espacio vacío que quedaba a la derecha en modo lista. */}
      {poolView==="columnas"&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
        {filtradas.map(carta=>{
          const est=ESTADOS[carta.estado]||ESTADOS.sin_publicar;
          const colorVenta=carta.tcgMarket&&carta.precioVentaUSD?(carta.precioVentaUSD>carta.tcgMarket?"#2e7d52":"#e53935"):null;
          return(
            <div key={carta.id} onClick={guardLongPressClick(()=>{abrirDetalleInv(carta.id,filtradas.map(x=>x.id));})}
              style={{display:"flex",gap:8,padding:"8px",border:"1px solid #f0f0f0",borderRadius:10,cursor:"pointer",alignItems:"flex-start"}}>
              <div style={{position:"relative",flexShrink:0}} {...bindLongPress(fotoHdDeFila(carta),"inv:"+carta.id,filtradas.map(x=>"inv:"+x.id))}>
                {(carta.image||pidDeFila(carta))
                  ?<FotoFB key={carta.id+"|"+(pidDeFila(carta)||"")} urls={urlsMiniDeFila(carta)} alt={carta.name} style={{width:40,borderRadius:5}}/>
                  :<div style={{width:40,height:56,borderRadius:5,background:"#f0f0f0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>🃏</div>
                }
                {carta.isDark&&<span style={{position:"absolute",top:-3,right:-3,fontSize:9}}>⚫</span>}
                {carta.estado==="hunting"&&<span style={{position:"absolute",top:-3,left:-3,fontSize:11}}>🗡️</span>}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:12,fontWeight:600,color:"#111",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{carta.name}</div>
                <div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#aaa",marginBottom:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{carta.condicion} · {carta.carpeta}</div>
                <div style={{fontFamily:"'Caveat',cursive",fontSize:16,fontWeight:700,color:colorVenta||"#111",lineHeight:1}}>{fmtUSD(carta.precioVentaUSD)}</div>
                {carta.tcgMarket&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:9,color:"#bbb",marginTop:1}}>{fmtUSD(carta.tcgMarket)} TCG</div>}
                <span style={{display:"inline-block",fontFamily:"'DM Sans',sans-serif",fontSize:8,background:est.bg,color:est.color,borderRadius:8,padding:"1px 6px",fontWeight:600,marginTop:4}}>{est.label}</span>
              </div>
            </div>
          );
        })}
      </div>}
      {poolView==="grid"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(90px,1fr))",gap:6}}>
        {filtradas.map(carta=>{
          const colorVenta=carta.tcgMarket&&carta.precioVentaUSD?(carta.precioVentaUSD>carta.tcgMarket?"#2e7d52":"#e53935"):null;
          return(
            <div key={carta.id} onClick={guardLongPressClick(()=>{abrirDetalleInv(carta.id,filtradas.map(x=>x.id));})}
              style={{cursor:"pointer",borderRadius:8,overflow:"hidden",border:"1px solid #f0f0f0",position:"relative"}}
              {...bindLongPress(fotoHdDeFila(carta),"inv:"+carta.id,filtradas.map(x=>"inv:"+x.id))}>
              {(carta.image||pidDeFila(carta))
                ?<FotoFB key={carta.id+"|"+(pidDeFila(carta)||"")} urls={urlsMiniDeFila(carta)} alt={carta.name} style={{width:"100%",display:"block"}}/>
                :<div style={{aspectRatio:"2/3",background:"#f0f0f0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>🃏</div>
              }
              {(carta.cantidad||1)>1&&<div style={{position:"absolute",top:2,left:2,background:"rgba(0,0,0,0.7)",borderRadius:4,padding:"1px 4px",fontFamily:"'DM Sans',sans-serif",fontSize:8,color:"#fff"}}>×{carta.cantidad}</div>}
              {carta.isDark&&<span style={{position:"absolute",top:2,right:2,fontSize:9}}>⚫</span>}
              {carta.estado==="hunting"&&<span style={{position:"absolute",top:carta.isDark?15:2,right:2,fontSize:12}}>🗡️</span>}
              <div style={{padding:"4px 5px",background:"#fff"}}>
                <div style={{fontFamily:"'Caveat',cursive",fontSize:14,fontWeight:700,color:colorVenta||"#111",lineHeight:1}}>{fmtUSD(carta.precioVentaUSD)}</div>
                {carta.tcgMarket&&<div style={{fontFamily:"'DM Sans',sans-serif",fontSize:8,color:"#bbb"}}>{fmtUSD(carta.tcgMarket)}</div>}
              </div>
            </div>
          );
        })}
      </div>}

      <div style={{height:8}}/>
    </MarcoPoke>
  );
}

export default PokecriptoPage;
