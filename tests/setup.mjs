// Test bootstrap: lets Node's test runner resolve the "@/..." alias and
// extensionless relative imports used by the Next.js source, and stubs "server-only".
import { registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stub = pathToFileURL(path.join(root, "tests", "server-only-stub.mjs")).href;

function withExtension(filePath) {
  for (const candidate of [filePath, `${filePath}.js`, `${filePath}.jsx`, path.join(filePath, "index.js")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") return { url: stub, shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const resolved = withExtension(path.join(root, specifier.slice(2)));
      if (resolved) return { url: pathToFileURL(resolved).href, shortCircuit: true, format: "module" };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const resolved = withExtension(path.resolve(parentDir, specifier));
      if (resolved && resolved.startsWith(root) && !resolved.includes("node_modules")) {
        return { url: pathToFileURL(resolved).href, shortCircuit: true, format: "module" };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    // Project source uses ESM syntax in .js files without "type": "module".
    if (url.startsWith(pathToFileURL(root).href) && !url.includes("node_modules") && url.endsWith(".js")) {
      return nextLoad(url, { ...context, format: "module" });
    }
    return nextLoad(url, context);
  },
});
