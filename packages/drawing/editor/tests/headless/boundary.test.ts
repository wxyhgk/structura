import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, relative } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { forbiddenImports, reachableFrom, sources } from "@structura/testkit/arch"

const SRC = fileURLToPath(new URL("../../src/", import.meta.url))
const HEADLESS = join(SRC, "headless")

// headless/ is the drawing page without its screen: reading, writing and drawing files as the
// editor does, for chem-structura/core and chem-structura/chem, which run in Node too.

test("headless/ uses only core, markush, the engine and its own files: no React, no browser", () => {
  const allowed = (spec: string) => (spec.startsWith("./") && !spec.includes("..")) || spec.startsWith("@structura/core") || spec === "@structura/markush" || spec.startsWith("@structura/markush/") || spec === "@structura/engine"
  const outside = forbiddenImports(HEADLESS, allowed)
  const browser = sources(HEADLESS).flatMap((file) => [...readFileSync(file, "utf8").matchAll(/\b(document|window|navigator|localStorage)\./g)].map((match) => `${relative(SRC, file)}: ${match[0]}`))
  assert.deepEqual([...outside, ...browser], [])
})

test("the entries without the editor, core and chem, reach only headless/", () => {
  for (const entry of ["core.ts", "chem.ts"]) {
    assert.deepEqual([...reachableFrom(SRC, [entry])].filter((file) => file !== entry && !file.startsWith("headless/")).sort(), [], entry)
  }
})

test("the rules above see headless/ and what the entries reach of it", () => {
  assert.ok(sources(HEADLESS).length >= 5)
  const core = reachableFrom(SRC, ["core.ts"])
  assert.ok(core.has("headless/cdxml.ts") && core.has("headless/read.ts") && core.has("headless/pictureSvg.ts"))
  assert.ok(reachableFrom(SRC, ["chem.ts"]).has("headless/drawOptions.ts"))
})
