import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { forbiddenImports, reachableFrom } from "@structura/testkit/arch"

const SRC = fileURLToPath(new URL("../../src/", import.meta.url))

/** What the published package is built from. */
const PUBLIC = ["index.ts", "core.ts", "chem.ts", "standalone.ts"]

// The site's 通式 (patent) page (variables, results, exports, the template library) is its own
// package, @structura/markush-page in packages/patent; the drawing page is this one. The 通式
// page builds on the drawing page, never the other way: an import from here into it would ship
// the 通式 page to every embedder. Its own rules are in packages/patent/tests/boundary.test.ts.

test("the published editor never reaches the 通式 page's code", () => {
  assert.deepEqual([...reachableFrom(SRC, PUBLIC)].filter((file) => file.startsWith("..")).sort(), [])
})

test("the drawing page never imports the 通式 page, by its name or its folder", () => {
  const patent = (spec: string) => spec === "@structura/markush-page" || spec.startsWith("@structura/markush-page/") || /(^|\/)patent\//.test(spec)
  assert.deepEqual(forbiddenImports(SRC, (spec) => !patent(spec)), [])
})

// The 通式 page takes from the drawing page only through its door, door.ts with its components
// in doorUi.ts: two files list everything the page depends on, and the page gets the editor's
// own modules through them.

const DOOR = ["door.ts", "doorUi.ts"]

test("the door only re-exports, and the published editor never reaches it", () => {
  const published = reachableFrom(SRC, PUBLIC)
  for (const door of DOOR) {
    const statements = readFileSync(join(SRC, door), "utf8")
      .replace(/^\s*\/\/.*$/gm, "")
      .split("\n")
      .filter((line) => line.trim() !== "")
    assert.ok(statements.length > 5, door)
    assert.deepEqual(statements.filter((line) => !/^export (type )?\{[^}]*\} from "[^"]+"$/.test(line)), [], door)
    assert.ok(!published.has(door), door)
  }
})

test("door.ts reaches no component, so the page's logic runs in Node", () => {
  assert.deepEqual([...reachableFrom(SRC, ["door.ts"])].filter((file) => file.endsWith(".tsx")), [])
})
