import assert from "node:assert/strict"
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

// How the repository is wired together, pinned so that moving packages about cannot silently
// drop one from the type check, the tests or CI, or change a package's name or entry points.
// It looks at paths only through the root package.json's workspaces, so it holds wherever they are.

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const read = (path: string) => JSON.parse(readFileSync(join(ROOT, path), "utf8"))
const root = read("package.json")

/** Every directory the workspaces globs name ("dir/*" is each child with a package.json; any other is itself). */
function workspaceDirs(): string[] {
  return (root.workspaces as string[]).flatMap((pattern) => {
    if (!pattern.endsWith("/*")) return [pattern]
    const parent = pattern.slice(0, -2)
    return readdirSync(join(ROOT, parent), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(ROOT, parent, entry.name, "package.json")))
      .map((entry) => `${parent}/${entry.name}`)
  })
}
const packages = workspaceDirs().map((dir) => ({ dir, ...read(`${dir}/package.json`) }))

const NAMES = ["@structura/ai", "@structura/backend", "@structura/core", "@structura/engine", "@structura/markush", "@structura/rdkit", "@structura/testkit", "chem-structura"]

test("every workspace has a package.json, and the packages' names are the ones everything imports", () => {
  const names = packages.map((pkg) => pkg.name as string)
  assert.equal(new Set(names).size, names.length, "no name twice")
  for (const name of NAMES) assert.ok(names.includes(name), `${name} is a workspace`)
})

test("each workspace is installed where node finds it by name, and is the folder the workspaces list says", () => {
  for (const pkg of packages) {
    const linked = join(ROOT, "node_modules", pkg.name)
    assert.ok(lstatSync(linked).isSymbolicLink(), `${pkg.name} is linked into node_modules`)
    assert.equal(realpathSync(linked), realpathSync(join(ROOT, pkg.dir)), pkg.name)
  }
})

test("every `structura-source` entry a package offers is a file that exists", () => {
  for (const pkg of packages) {
    for (const [entry, target] of Object.entries<Record<string, string> | string>(pkg.exports ?? {})) {
      const source = typeof target === "string" ? target : target["structura-source"]
      if (source == null) continue
      assert.ok(existsSync(join(ROOT, pkg.dir, source)), `${pkg.name} ${entry} → ${source}`)
    }
  }
})

test("the published package keeps its name and its five entries", () => {
  const published = packages.find((pkg) => pkg.name === "chem-structura")
  assert.ok(published)
  assert.deepEqual(Object.keys(published.exports), [".", "./core", "./chem", "./standalone", "./style.css"])
  assert.deepEqual(
    Object.values<Record<string, string>>(published.exports).map((target) => Object.keys(target)),
    [["structura-source", "types", "default"], ["structura-source", "types", "default"], ["structura-source", "types", "default"], ["structura-source", "types", "default"], ["structura-source", "default"]],
  )
  assert.deepEqual(
    Object.values<Record<string, string>>(published.exports).map((target) => target.default),
    ["./dist/index.js", "./dist/core.js", "./dist/chem.js", "./dist/standalone.js", "./dist/style.css"],
  )
  assert.deepEqual(published.files, ["dist", "README.md", "CHANGELOG.md", "LICENSE"])
  assert.equal(published.publishConfig.access, "public")
})

test("the root type check (tsc -b) reaches every workspace that has a tsconfig.json", () => {
  const referenced = (read("tsconfig.json").references as Array<{ path: string }>).map((reference) => resolve(ROOT, reference.path))
  for (const pkg of packages) {
    if (!existsSync(join(ROOT, pkg.dir, "tsconfig.json"))) continue
    assert.ok(referenced.includes(resolve(ROOT, pkg.dir)), `${pkg.dir} is in tsconfig.json's references`)
  }
})

/** The globs of the root `npm test`, as regular expressions over repository-relative paths. */
function testGlobs(): RegExp[] {
  const globs = [...(root.scripts.test as string).matchAll(/"([^"]+\.test\.ts)"/g)].map((match) => match[1])
  return globs.map((glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\//g, "\0").replace(/\*/g, "[^/]*").replace(/\0/g, "(?:.*/)?")}$`))
}

function testFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : testFiles(path)
    return entry.name.endsWith(".test.ts") ? [path] : []
  })
}

test("the root `npm test` runs every test file of every workspace, and the app's own", () => {
  const globs = testGlobs()
  assert.ok(globs.length >= 2)
  assert.ok(globs.some((glob) => glob.test("tests/handoff.test.ts")) && !globs.some((glob) => glob.test("scripts/handoff.test.ts")), "the globs mean what they say")
  const files = [...packages.filter((pkg) => existsSync(join(ROOT, pkg.dir, "tests"))).flatMap((pkg) => testFiles(`${pkg.dir}/tests`)), ...testFiles("tests")]
  assert.ok(files.length > 100)
  const missed = files.filter((file) => !globs.some((glob) => glob.test(file)))
  assert.deepEqual(missed, [])
})

test("CI runs the tests of every workspace on its own (the published package as the app suite)", () => {
  const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8")
  const matrix = /suite:\s*\[([^\]]*)\]/.exec(ci)?.[1].match(/"([^"]+)"/g)?.map((name) => name.slice(1, -1))
  assert.ok(matrix, "ci.yml has a test matrix")
  for (const pkg of packages) {
    if (!pkg.scripts?.test) continue
    assert.ok(matrix.includes(pkg.name) || (pkg.name === "chem-structura" && matrix.includes("app")), `${pkg.name} is in CI's test matrix`)
  }
  assert.ok(matrix.includes("app"))
  assert.match(root.scripts["test:app"], /-w chem-structura/)
})

test("the root commands that name a file name one that exists", () => {
  const backend = /\s(\S+\.ts)$/.exec(root.scripts.backend)?.[1]
  assert.ok(backend && existsSync(join(ROOT, backend)), `npm run backend starts ${backend}`)
  assert.equal(relative(ROOT, resolve(ROOT, backend!)).endsWith("main.ts"), true)
  assert.ok(existsSync(join(ROOT, "e2e/playwright.config.ts")))
  assert.match(root.scripts["test:e2e"], /-c e2e/)
  for (const script of ["dev", "build", "preview"]) assert.match(root.scripts[script], /--conditions=structura-source/, script)
  assert.equal(root.scripts.typecheck, "tsc -b")
  assert.equal(root.scripts.lint, "oxlint --deny-warnings")
})

test("the published package's own commands are all still there", () => {
  const published = packages.find((pkg) => pkg.name === "chem-structura")!
  for (const name of ["test", "check:dist", "tokens", "build"]) assert.ok(published.scripts[name], name)
  const build: string = published.scripts.build
  assert.match(build, /vite build/)
  assert.match(build, /vite\.standalone\.config\.ts/)
  assert.match(build, /build-types\.mjs/)
  assert.match(published.scripts["check:dist"], /check-dist\.mjs/)
})
