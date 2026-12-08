import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve, sep } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { forbiddenImports, importsOf, sources } from "../src/arch.ts"

test("every form of import is seen", () => {
  const dir = mkdtempSync(join(tmpdir(), "arch-"))
  const file = join(dir, "a.ts")
  writeFileSync(file, `import x from "one"\nimport { y } from 'two'\nimport "three"\nexport { z } from "four"\nconst w = await import("five")\nconst v = await import('six')\n`)
  assert.deepEqual(importsOf(file).sort(), ["five", "four", "one", "six", "three", "two"])
  // Words in strings are not imports: an error message saying "away from" stays a message.
  writeFileSync(file, `throw new Error("cannot point away from")\nconst s = "import me"\nimport {\n  a,\n  b,\n} from "seven"\n`)
  assert.deepEqual(importsOf(file), ["seven"])
})

test("product code never imports the testkit", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url))
  const dirs = ["src", "packages/drawing/editor/src", "packages/patent/src", "packages/core/model/src", "packages/core/markush/src", "packages/drawing/engine/src", "server/ai/src", "packages/core/rdkit/src", "server/backend/src"]
  assert.deepEqual(dirs.flatMap((dir) => forbiddenImports(join(root, dir), (spec) => !spec.startsWith("@structura/testkit")).map((line) => `${dir}/${line}`)), [])
})

// The layers, each building only on those below it:
//   foundation  packages/core/*     the molecule model, generic formulas, RDKit: no screen, browser or Node alike
//   drawing     packages/drawing/*  the engine and the editor (published as chem-structura)
//   patent      packages/patent     the 通式 page, through the drawing page's door alone
// with the servers (server/*) and the site's shell (src/) beside them.

const ROOT = fileURLToPath(new URL("../../../", import.meta.url))
/** Each package's src under a layer's folder (packages/core → packages/core/model/src, …). */
const layer = (dir: string) =>
  readdirSync(join(ROOT, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(ROOT, dir, entry.name, "src")))
    .map((entry) => join(ROOT, dir, entry.name, "src"))
const FOUNDATION = layer("packages/core")
const DRAWING = layer("packages/drawing")
const PATENT = join(ROOT, "packages/patent/src")
const DOOR = ["door.ts", "doorUi.ts"].map((file) => join(ROOT, "packages/drawing/editor/src", file))

/** A bare specifier is one of `names`, or a subpath of one. */
const oneOf = (names: string[]) => (spec: string) => names.some((name) => spec === name || spec.startsWith(`${name}/`))
const UPPER_LAYERS = oneOf(["@structura/engine", "chem-structura", "@structura/markush-page", "@structura/ai", "@structura/backend"])

/** Imports in `dirs` that `wrong(spec, target)` refuses; `target` is the file a relative import names, else null. */
function offences(dirs: string[], wrong: (spec: string, target: string | null) => boolean): string[] {
  return dirs.flatMap((dir) =>
    sources(dir).flatMap((file) =>
      importsOf(file)
        .filter((spec) => wrong(spec, spec.startsWith(".") ? resolve(dirname(file), spec) : null))
        .map((spec) => `${relative(ROOT, file)}: ${spec}`),
    ),
  )
}

test("the layers' folders are where these rules look", () => {
  const names = (dirs: string[]) => dirs.map((dir) => relative(ROOT, dir).split(sep).join("/")).sort()
  assert.deepEqual(names(FOUNDATION), ["packages/core/markush/src", "packages/core/model/src", "packages/core/rdkit/src"])
  assert.deepEqual(names(DRAWING), ["packages/drawing/editor/src", "packages/drawing/engine/src"])
  assert.ok(sources(PATENT).length > 50 && DOOR.every((door) => existsSync(door)))
})

test("the foundation uses neither layer above it, nor the servers: by name or by path", () => {
  const core = join(ROOT, "packages/core") + sep
  assert.deepEqual(offences(FOUNDATION, (spec, target) => UPPER_LAYERS(spec) || (target != null && !target.startsWith(core))), [])
})

test("the drawing page never uses the patent page: by name or by path", () => {
  const patent = join(ROOT, "packages/patent") + sep
  assert.deepEqual(offences(DRAWING, (spec, target) => oneOf(["@structura/markush-page"])(spec) || (target != null && target.startsWith(patent))), [])
})

/** What the patent page may use by name: the foundation, the AI's browser side, React and the UI's own libraries. */
const PATENT_USES = oneOf(["@structura/core", "@structura/markush", "@structura/rdkit", "@structura/ai", "react", "lucide-react", "@rdkit/rdkit"])

test("the patent page uses the drawing page only through its door, and by name only the foundation, the AI, React and its UI libraries", () => {
  const own = PATENT + sep
  assert.deepEqual(offences([PATENT], (spec, target) => (target == null ? !PATENT_USES(spec) : !target.startsWith(own) && !DOOR.includes(target))), [])
})

test("the rules above see what they forbid", () => {
  const found = (dirs: string[], wanted: (spec: string, target: string | null) => boolean) => offences(dirs, wanted).length
  // The patent page does go through the door, and does use the foundation by name: refused, they would show.
  assert.ok(found([PATENT], (_spec, target) => target != null && DOOR.includes(target)) > 20)
  assert.ok(found([PATENT], (spec) => oneOf(["@structura/core"])(spec)) > 20)
  // The drawing page does use the foundation by path-free names; the foundation does import its own files.
  assert.ok(found(DRAWING, (spec) => oneOf(["@structura/core"])(spec)) > 20)
  assert.ok(found(FOUNDATION, (_spec, target) => target != null) > 100)
  // And the name checks know the layers' package names.
  assert.ok(UPPER_LAYERS("chem-structura/core") && UPPER_LAYERS("@structura/engine") && !UPPER_LAYERS("@structura/core"))
})
