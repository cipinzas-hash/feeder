// Hoja de placeholders para imprimir (proxies en escala de grises), UNA sola plantilla para Pokémon, Yu-Gi-Oh! y Digimon (8-dic-2026).
// Sin React ni red. `cartas`: [{image, col, set, num}] en el orden en que se imprimen; 6 por hoja (3×2); `ancho`/`alto` en mm (63×88 Pokémon y
// Digimon, 59×86 Yu-Gi-Oh!). Devuelve el HTML completo; quien lo llama lo abre en una ventana y la hoja se imprime sola al cargar las imágenes.
export const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const POR_HOJA = 6;

export function htmlPlaceholders({ titulo = "", tipo = "placeholders", cartas = [], ancho = 63, alto = 88 }) {
  const paginas = [];
  for (let i = 0; i < cartas.length; i += POR_HOJA) paginas.push(cartas.slice(i, i + POR_HOJA));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHtml(titulo)} — ${escHtml(tipo)}</title><style>
      @page{size:250mm 190mm;margin:0;}
      *{box-sizing:border-box;}
      body{margin:0;font-family:sans-serif;background:#fff;}
      .page{width:250mm;height:189mm;display:grid;grid-template-columns:repeat(3,${ancho}mm);grid-template-rows:repeat(2,${alto}mm);gap:2mm;justify-content:center;align-content:center;page-break-after:always;overflow:hidden;}
      .page:last-child{page-break-after:auto;}
      .card{width:${ancho}mm;height:${alto}mm;position:relative;border:0.3mm dashed #999;overflow:hidden;background:#fff;}
      .card img{width:100%;height:100%;object-fit:cover;filter:grayscale(1);display:block;}
      .label{position:absolute;bottom:0;left:0;right:0;background:rgba(255,255,255,0.88);font-size:7pt;padding:1mm 1.5mm;text-align:center;color:#000;line-height:1.2;overflow-wrap:anywhere;}
      .label .col{font-weight:bold;}
      .label .num{font-weight:bold;}
      .proxy{position:absolute;top:2mm;right:2mm;background:#fff;border:0.3mm solid #000;font-size:6pt;padding:0.5mm 1.5mm;font-weight:bold;color:#000;}
    </style></head><body>
      ${paginas.map(pagina => `<div class="page">${pagina.map(d => `
        <div class="card">
          ${d.image ? `<img src="${escHtml(d.image)}"/>` : ""}
          <div class="label"><div class="col">${escHtml(d.col)}</div><div>${escHtml(d.set)}</div><div class="num">${escHtml(d.num)}</div></div>
          <div class="proxy">PROXY</div>
        </div>`).join("")}</div>`).join("")}
      <script>
        window.onload=function(){
          var imgs=Array.prototype.slice.call(document.images);
          Promise.all(imgs.map(function(img){
            return img.complete?Promise.resolve():new Promise(function(res){img.onload=img.onerror=res;});
          })).then(function(){ window.print(); });
        };
      </script>
    </body></html>`;
}
