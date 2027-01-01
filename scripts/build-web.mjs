import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const assetIndex = path.join(rootDir, "app", "src", "main", "assets", "index.html");

function readSource(rel) {
  const file = path.join(rootDir, rel);
  if (!fs.existsSync(file)) throw new Error("Brak źródła: " + rel);
  return fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
}

function escapeScript(js) {
  return js.replace(/<\/script/gi, "<\\/script");
}

const template = readSource("src/index.html");
const css = readSource("src/game.css") + "\n" + readSource("src/ui-final.css");
const core = escapeScript(readSource("src/core.js"));
const game = escapeScript(readSource("src/game.js") + "\n" + readSource("src/ui-final.js").replace(/^export /gm, ""));
const nativePath = path.join(rootDir, "src", "native-wasm.js");
const native = fs.existsSync(nativePath) ? escapeScript(readSource("src/native-wasm.js")) : "";

let html = template
  .replace(/<link rel="stylesheet" href="\.\/ui-final\.css">\n?/, "")
  .replace(/<script type="module" src="\.\/ui-final\.js"><\/script>\n?/, "")
  .replace("/*__CSS__*/", () => css)
  .replace("/*__CORE__*/", () => core + "\n" + native)
  .replace("/*__GAME__*/", () => game);

for (const placeholder of ["/*__CSS__*/", "/*__CORE__*/", "/*__GAME__*/"]) {
  if (html.includes(placeholder)) throw new Error("Niezastąpiony placeholder: " + placeholder);
}

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });
fs.mkdirSync(path.dirname(assetIndex), { recursive: true });
fs.writeFileSync(path.join(distDir, "index.html"), html);
fs.writeFileSync(assetIndex, html);
console.log(`Zbudowano dist/index.html i app/src/main/assets/index.html (${html.length} znaków, natywny WASM: ${native ? "tak" : "nie"})`);
