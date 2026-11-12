// Lets Node's built-in TypeScript type stripping (Node >= 22.18 / 24) resolve the
// extensionless relative imports that webpack and tsc accept, so the framework-free
// Studio modules can be unit tested with `node --test` and no extra dependencies.
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
      const candidate = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(candidate))) {
        return nextResolve(candidate.href, context);
      }
    }
    return nextResolve(specifier, context);
  }
});
