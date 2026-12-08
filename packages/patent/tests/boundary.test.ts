import assert from "node:assert/strict"
import { dirname, join, relative, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { importsOf, reachableFrom, sources } from "@structura/testkit/arch"

const SRC = fileURLToPath(new URL("../src/", import.meta.url))
/** The drawing page's sources, wherever chem-structura's folder is. */
const DRAWING = dirname(fileURLToPath(import.meta.resolve("chem-structura")))
/** What the published package is built from. */
const PUBLIC = ["index.ts", "core.ts", "chem.ts", "standalone.ts"]
/** The drawing page's door for this page (see its door.ts). */
const DOOR = ["door.ts", "doorUi.ts"].map((file) => join(DRAWING, file))

// The 通式 (patent) page builds on the drawing page (chem-structura) and reaches it only
// through its door: door.ts, and doorUi.ts for the components. The drawing page's side of the
// rule is its tests/editor/markushBoundary.test.ts.

/** Imports here that land outside this package other than on the door, and any of the engine's. */
function pastTheDoor(): string[] {
  return sources(SRC).flatMap((file) =>
    importsOf(file)
      .filter((spec) => {
        if (spec === "@structura/engine" || spec.startsWith("@structura/engine/")) return true
        if (!spec.startsWith(".")) return false
        const target = resolve(dirname(file), spec)
        return !target.startsWith(SRC) && !DOOR.includes(target)
      })
      .map((spec) => `${relative(SRC, file)}: ${spec}`),
  )
}

test("the 通式 page reaches the drawing page only through its door, the engine included", () => {
  assert.deepEqual(pastTheDoor(), [])
})

test("the rule above sees the page's imports through the door", () => {
  const throughDoor = sources(SRC).filter((file) => importsOf(file).some((spec) => spec.startsWith(".") && DOOR.includes(resolve(dirname(file), spec))))
  assert.ok(throughDoor.length > 20, `${throughDoor.length} files use the door`)
  const page = reachableFrom(SRC, ["index.ts"])
  assert.ok(DOOR.every((door) => page.has(relative(SRC, door))))
})

test("everything here is the page's: its entry reaches it, and the published editor does not need it", () => {
  const page = reachableFrom(SRC, ["index.ts"])
  assert.ok(page.has("workspace/ResultsPane.tsx") && page.has("MarkushEditor.tsx"), "the rules above see the page")
  assert.deepEqual(sources(SRC).map((file) => relative(SRC, file)).filter((file) => !page.has(file)).sort(), [])
  // What the page reaches of the drawing page, through the door, the published editor uses too:
  // a file under editor/ that only the page uses belongs here.
  const published = reachableFrom(DRAWING, PUBLIC)
  const reached = [...page].map((file) => relative(DRAWING, join(SRC, file))).filter((file) => !file.startsWith(".."))
  assert.ok(reached.some((file) => file.startsWith("editor/")), "the rule sees the editor's files")
  assert.deepEqual(reached.filter((file) => file.startsWith("editor/") && !published.has(file)).sort(), [])
})
