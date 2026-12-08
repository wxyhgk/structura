import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { DEFAULT_DB } from "../src/config.ts"
import { readWordConfig } from "../src/word.ts"

// Where the backend finds and keeps things on this machine, by the folders it sits in: its
// default database in its own folder, and chem2office beside the repository. Located by
// walking up to package.json files, so the tests hold wherever the backend is moved to.

/** The nearest folder above `from` that has a package.json satisfying `wanted`. */
function above(from: string, wanted: (pkg: { name?: string; workspaces?: unknown }) => boolean): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const file = join(dir, "package.json")
    if (existsSync(file) && wanted(JSON.parse(readFileSync(file, "utf8")))) return dir
    assert.notEqual(dirname(dir), dir, "reached the top of the disk")
  }
}
const HERE = dirname(fileURLToPath(import.meta.url))
const BACKEND = above(HERE, (pkg) => pkg.name === "@structura/backend")
const REPOSITORY = above(HERE, (pkg) => pkg.workspaces != null)

test("the default database is data/structura.db in the backend's own folder, whatever folder the server starts in", () => {
  assert.equal(DEFAULT_DB, join(BACKEND, "data", "structura.db"))
})

test("chem2office is looked for beside the repository (../chem2office), and nowhere when it is not there", () => {
  const beside = resolve(REPOSITORY, "..", "chem2office")
  const { dir } = readWordConfig({})
  assert.equal(dir, existsSync(beside) ? beside : null)
  // The place itself, as word.ts spells it: a path from word.ts's own folder that ends at that sibling.
  const source = readFileSync(join(BACKEND, "src", "word.ts"), "utf8")
  const spelled = /const SIBLING = fileURLToPath\(new URL\("([^"]+)", import\.meta\.url\)\)/.exec(source)?.[1]
  assert.ok(spelled, "word.ts names the sibling by a path from itself")
  assert.equal(fileURLToPath(new URL(spelled, `file://${join(BACKEND, "src", "word.ts")}`)), beside)
})

test("CHEM2OFFICE_DIR takes the place of the sibling, made absolute; blank counts as not set", () => {
  assert.equal(readWordConfig({ CHEM2OFFICE_DIR: "relative/c2o" }).dir, resolve("relative/c2o"))
  assert.equal(readWordConfig({ CHEM2OFFICE_DIR: "   " }).dir, readWordConfig({}).dir)
  assert.equal(readWordConfig({ CHEM2OFFICE_PYTHON: "  " }).python, "python3")
})
