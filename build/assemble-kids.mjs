// Build aparte de Angst Kids -> angstappkids/index.html. No importa nada de los módulos del adulto.
import { build } from "esbuild";
import { writeFileSync, mkdirSync } from "fs";

const r = await build({ entryPoints: ["kids/core/App.jsx"], bundle: true, write: false, format: "iife", globalName: "__kids", jsx: "transform", target: "es2020" });
const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Angst Kids</title>
<link rel="manifest" href="manifest.webmanifest"/>
<meta name="theme-color" content="#ffffff"/>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=DM+Sans&display=swap" rel="stylesheet"/>
<script crossorigin="anonymous" src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"></script>
<script crossorigin="anonymous" src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"></script>
</head>
<body style="margin:0;background:#fff">
<div id="root"></div>
<script>
${r.outputFiles[0].text}
ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(__kids.default));
</script>
</body>
</html>
`;
mkdirSync("angstappkids", { recursive: true });
writeFileSync("angstappkids/index.html", html);
writeFileSync("angstappkids/manifest.webmanifest", JSON.stringify({ name: "Angst Kids", short_name: "Angst Kids", start_url: "./", scope: "./", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
  icons: [192, 512].map(n => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })) }, null, 2));
console.log("OK -> angstappkids/index.html");
