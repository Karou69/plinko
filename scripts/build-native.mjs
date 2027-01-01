import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "native", "plinko_core.cpp");
const outJs = path.join(root, "src", "native-wasm.js");
const args = new Set(process.argv.slice(2));
const strict = args.has("--strict") || process.env.PLINKO_NATIVE_STRICT === "1" ||
  process.env.CI === "true";
const allowStale = args.has("--allow-stale");
const checkOnly = args.has("--check");

function sourceHash() {
  return crypto.createHash("sha256").update(fs.readFileSync(src)).digest("hex");
}

function embeddedHash() {
  if (!fs.existsSync(outJs)) return null;
  const match = fs.readFileSync(outJs, "utf8").match(/source-sha256: ([0-9a-f]{64})/);
  return match ? match[1] : null;
}

async function verifyArtifact() {
  if (!fs.existsSync(outJs)) throw new Error("Brak src/native-wasm.js");
  const current = sourceHash();
  const embedded = embeddedHash();
  if (embedded !== current) {
    throw new Error(
      "src/native-wasm.js nie odpowiada native/plinko_core.cpp " +
      `(artefakt: ${embedded || "brak hasha"}, źródło: ${current}). ` +
      "Zbuduj ponownie: npm run build:native -- --strict"
    );
  }
  const text = fs.readFileSync(outJs, "utf8");
  const match = text.match(/"([A-Za-z0-9+/=]+)"/);
  if (!match) throw new Error("src/native-wasm.js nie zawiera base64 WASM");
  const bytes = Buffer.from(match[1], "base64");
  const { instance } = await WebAssembly.instantiate(bytes, {});
  for (const name of ["memory", "plinko_balls_ptr", "plinko_pegs_ptr",
    "plinko_max_balls", "plinko_max_pegs", "plinko_ball_stride",
    "plinko_peg_stride", "plinko_set_counts", "plinko_set_field", "plinko_step"]) {
    if (!instance.exports[name]) throw new Error("WASM nie eksportuje " + name);
  }
  return { bytes: bytes.length, hash: current };
}

function findClang() {
  const candidates = [];
  const ndkRoot = path.join(process.env.HOME || "", "workspace", "android-sdk", "ndk");
  if (fs.existsSync(ndkRoot)) {
    for (const version of fs.readdirSync(ndkRoot).sort().reverse()) {
      candidates.push(path.join(
        ndkRoot, version, "toolchains", "llvm", "prebuilt", "linux-x86_64", "bin", "clang++"
      ));
    }
  }
  candidates.push("clang++");
  return candidates.find((candidate) => {
    if (candidate !== "clang++") return fs.existsSync(candidate);
    return spawnSync(candidate, ["--version"], { stdio: "ignore" }).status === 0;
  });
}

if (checkOnly) {
  const result = await verifyArtifact();
  console.log(`WASM OK: ${result.bytes} B, source-sha256 ${result.hash}`);
  process.exit(0);
}

const clang = findClang();
if (!clang) {
  const current = sourceHash();
  const embedded = embeddedHash();
  if (strict) {
    throw new Error("Tryb strict/CI: brak clang++ do zbudowania natywnego rdzenia WASM");
  }
  if (embedded === current) {
    console.warn("UWAGA: brak clang++, używam istniejącego src/native-wasm.js zgodnego ze źródłem C++.");
    process.exit(0);
  }
  if (allowStale && fs.existsSync(outJs)) {
    console.warn("UWAGA: --allow-stale, używam nieaktualnego src/native-wasm.js mimo zmiany źródła C++.");
    process.exit(0);
  }
  throw new Error(
    "Brak clang++, a src/native-wasm.js jest nieaktualny albo bez hasha źródła. " +
    "Zainstaluj clang++/NDK albo jawnie użyj --allow-stale tylko lokalnie."
  );
}

const tmpWasm = path.join(root, "native", "plinko_core.wasm");
execFileSync(clang, [
  "--target=wasm32", "-std=c++20", "-O3", "-fno-exceptions", "-fno-rtti",
  "-nostdlib", "-Wl,--no-entry",
  "-Wl,--export=plinko_balls_ptr", "-Wl,--export=plinko_pegs_ptr",
  "-Wl,--export=plinko_max_balls", "-Wl,--export=plinko_max_pegs",
  "-Wl,--export=plinko_ball_stride", "-Wl,--export=plinko_peg_stride",
  "-Wl,--export=plinko_set_counts", "-Wl,--export=plinko_set_field", "-Wl,--export=plinko_step",
  "-Wl,--export-memory",
  "-o", tmpWasm, src
], { stdio: "inherit" });

const wasm = fs.readFileSync(tmpWasm);
const b64 = wasm.toString("base64");
const hash = sourceHash();
fs.writeFileSync(outJs,
  "// Wygenerowane przez scripts/build-native.mjs z native/plinko_core.cpp (C++20 -> WASM).\n" +
  "// Nie edytuj ręcznie. Brak tego pliku = gra używa fallbacku JS.\n" +
  `// source-sha256: ${hash}\n` +
  "globalThis.PlinkoNativeWasmBase64 = " + JSON.stringify(b64) + ";\n");
const verified = await verifyArtifact();
console.log(`Natywny rdzeń WASM: ${verified.bytes} B -> src/native-wasm.js (${b64.length} znaków base64), source-sha256 ${hash}`);
