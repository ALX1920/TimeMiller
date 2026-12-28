// Pone a cada JS y CSS una versión sacada de su contenido (time.js?v=1a2b3c4d).
//
// GitHub Pages deja guardar los archivos 10 minutos. Sin versión, quien visitó
// la página poco antes de publicar puede mezclar archivos viejos y nuevos.
//
//   node scripts/version.js          actualiza las versiones
//   node scripts/version.js --check  solo comprueba; falla si falta actualizar

const { createHash } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { dirname, join } = require("node:path");

const root = join(__dirname, "..");
const check = process.argv.includes("--check");
const outdated = [];

// Aplica las versiones a las rutas que encuentra el patrón y devuelve el texto
function stamp(file, pattern) {
  const original = readFileSync(join(root, file), "utf8");
  let count = 0;

  const updated = original.replace(pattern, (match, before, path, after) => {
    count += 1;
    const target = join(dirname(file), path);
    const content = contents[target] ?? readFileSync(join(root, target));
    const version = createHash("sha256").update(content).digest("hex").slice(0, 8);
    return `${before}${path}?v=${version}${after}`;
  });

  if (count === 0) throw new Error(`No encontré archivos para versionar en ${file}`);
  if (updated !== original) {
    outdated.push(file);
    if (!check) writeFileSync(join(root, file), updated);
  }
  return updated;
}

// main.css va primero: sus versiones cambian su contenido y, con él, la suya
const contents = {};
const mainCss = join("styles", "main.css");
contents[mainCss] = stamp(mainCss, /(@import url\(")([^"?]+\.css)(?:\?v=\w+)?("\))/g);
stamp("index.html", /((?:src|href)=")((?:js|styles)\/[^"?]+\.(?:js|css))(?:\?v=\w+)?(")/g);

if (check && outdated.length > 0) {
  console.error(`Versiones desactualizadas en: ${outdated.join(", ")}`);
  console.error("Ejecuta: node scripts/version.js");
  process.exit(1);
}
console.log(outdated.length > 0 ? `Actualizado: ${outdated.join(", ")}` : "Versiones al día");
