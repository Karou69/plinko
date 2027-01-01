import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const src = path.join(root, "native", "plinko_core.cpp");
const outJs = path.join(root, "src", "native-wasm.js");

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
  return candidates.find((c) => c === "clang++" || fs.existsSync(c));
}

const clang = findClang();
if (!clang) {
  if (fs.existsSync(outJs)) {
    console.log("Brak clang++ — zostawiam istniejący src/native-wasm.js");
    process.exit(0);
  }
  throw new Error("Brak clang++ do zbudowania natywnego rdzenia WASM");
}

const tmpWasm = path.join(root, "native", "plinko_core.wasm");
execFileSync(clang, [
  "--target=wasm32", "-std=c++20", "-O3", "-fno-exceptions", "-fno-rtti",
  "-nostdlib", "-Wl,--no-entry",
  "-Wl,--export=plinko_balls_ptr", "-Wl,--export=plinko_pegs_ptr",
  "-Wl,--export=plinko_max_balls", "-Wl,--export=plinko_max_pegs",
  "-Wl,--export=plinko_ball_stride", "-Wl,--export=plinko_peg_stride",
  "-Wl,--export=plinko_set_counts", "-Wl,--export=plinko_step",
  "-Wl,--export-memory",
  "-o", tmpWasm, src
], { stdio: "inherit" });

const wasm = fs.readFileSync(tmpWasm);
const b64 = wasm.toString("base64");
fs.writeFileSync(outJs,
  "// Wygenerowane przez scripts/build-native.mjs z native/plinko_core.cpp (C++20 -> WASM).\n" +
  "// Nie edytuj ręcznie. Brak tego pliku = gra używa fallbacku JS.\n" +
  "globalThis.PlinkoNativeWasmBase64 = " + JSON.stringify(b64) + ";\n");
console.log(`Natywny rdzeń WASM: ${wasm.length} B -> src/native-wasm.js (${b64.length} znaków base64)`);
