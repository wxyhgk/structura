import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { forbiddenImports, importsOf, reachableFrom, sources } from "@structura/testkit/arch"

const SRC = fileURLToPath(new URL("../../src/", import.meta.url))

/** What the published package is built from. */
const PUBLIC = ["index.ts", "core.ts", "chem.ts", "standalone.ts"]

// The site's 通式 page (variables, results, exports, the template library) lives in page/,
// reached through markushPage.ts; the editor in editor/. The page builds on the editor, never
// the other way: an import from the editor into page/ would ship the page to every embedder.

test("the published editor never reaches the 通式 page's code", () => {
  assert.deepEqual([...reachableFrom(SRC, PUBLIC)].filter((file) => file.startsWith("page/")).sort(), [])
})

test("the editor never imports from page/", () => {
  assert.deepEqual(forbiddenImports(join(SRC, "editor"), (spec) => !/(^|\/)page\//.test(spec)), [])
})

test("everything in page/ is the page's: its entry reaches it, and the published editor does not need it", () => {
  const page = reachableFrom(SRC, ["markushPage.ts"])
  assert.ok(page.has("page/workspace/ResultsPane.tsx") && page.has("page/MarkushEditor.tsx"), "the rules above see the page")
  const published = reachableFrom(SRC, PUBLIC)
  // A file under editor/ that only the page uses belongs in page/.
  assert.deepEqual([...page].filter((file) => file.startsWith("editor/") && !published.has(file)).sort(), [])
})

// The 通式 page takes from the drawing page only through its door, door.ts with its components
// in doorUi.ts: two files list everything the page depends on, and the page gets the editor's
// own modules through them.

const DOOR = ["door.ts", "doorUi.ts"]

/** Imports in page/ that land outside page/ other than on the door, and any of the engine's. */
function pastTheDoor(): string[] {
  const page = join(SRC, "page")
  return sources(page).flatMap((file) =>
    importsOf(file)
      .filter((spec) => {
        if (spec === "@structura/engine" || spec.startsWith("@structura/engine/")) return true
        if (!spec.startsWith(".")) return false
        const target = resolve(dirname(file), spec)
        return !target.startsWith(page + "/") && !DOOR.includes(relative(SRC, target))
      })
      .map((spec) => `${relative(SRC, file)}: ${spec}`),
  )
}

test("the 通式 page reaches the drawing page only through its door, the engine included", () => {
  assert.deepEqual(pastTheDoor(), [])
})

test("the rule above sees the page's imports through the door", () => {
  const page = join(SRC, "page")
  const throughDoor = sources(page).filter((file) => importsOf(file).some((spec) => spec.startsWith(".") && DOOR.includes(relative(SRC, resolve(dirname(file), spec)))))
  assert.ok(throughDoor.length > 20, `${throughDoor.length} files use the door`)
  const page_ = reachableFrom(SRC, ["markushPage.ts"])
  assert.ok(DOOR.every((door) => page_.has(door)))
})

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
