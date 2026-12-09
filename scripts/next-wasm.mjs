// Runs `next <command> --webpack` with Next's WebAssembly compiler.
//
// Only needed on machines where the native SWC binary cannot load, for example
// Windows with Smart App Control blocking "next-swc.win32-x64-msvc.node".
// Usage: npm run dev:wasm | npm run build:wasm
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wasmDir = path.dirname(require.resolve("@next/swc-wasm-nodejs/package.json"));
const nextBin = require.resolve("next/dist/bin/next");
const args = [nextBin, ...process.argv.slice(2), "--webpack"];

const child = spawn(process.execPath, args, {
  stdio: "inherit",
  env: { ...process.env, NEXT_TEST_WASM_DIR: wasmDir },
});
child.on("exit", (code) => process.exit(code ?? 1));
