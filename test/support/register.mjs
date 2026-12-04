// Lets `node --test` import the library's sources as they are: resolves
// extension-less relative imports ("./utils" → ./utils.ts / .tsx) and
// compiles .tsx with the TypeScript compiler already in devDependencies.
// .ts files keep using Node's own type stripping (Node >= 22.18).
import { register } from "node:module"

register("./ts-hooks.mjs", import.meta.url)
