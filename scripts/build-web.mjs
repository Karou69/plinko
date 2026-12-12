import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

const rootIndex = path.join(rootDir, "index.html");
const androidAssetIndex = path.join(rootDir, "app", "src", "main", "assets", "index.html");
const sourceIndex = fs.existsSync(rootIndex) ? rootIndex : androidAssetIndex;

if (!fs.existsSync(sourceIndex)) {
  throw new Error("Brak pliku index.html do skopiowania do dist/");
}

fs.copyFileSync(sourceIndex, path.join(distDir, "index.html"));

for (const folder of ["assets", "css", "js"]) {
  const srcFolder = path.join(rootDir, folder);
  if (fs.existsSync(srcFolder) && fs.statSync(srcFolder).isDirectory()) {
    fs.cpSync(srcFolder, path.join(distDir, folder), { recursive: true });
  }
}

console.log(`Skopiowano ${path.relative(rootDir, sourceIndex)} -> dist/index.html`);
