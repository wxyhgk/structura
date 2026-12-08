// What the published package chem-structura is, as data, so that one build can be compared
// with another: before and after files are moved, the package must come out the same.
//
//   node scripts/dist-fingerprint.mjs <package dir> --out baseline.json      write it (after a build)
//   node scripts/dist-fingerprint.mjs <package dir> --against baseline.json  compare with it, exit 1 on a difference
//   (add --dump <dir> to also write each built .d.ts, chunk names made stable, for diffing by hand)
//
// scripts/baselines/chem-structura-dist.json is the package as it was before the directories were
// reorganised (layers: foundation, drawing page, patent page): after the move, build the package and
//   node scripts/dist-fingerprint.mjs <package dir> --against scripts/baselines/chem-structura-dist.json
//
// <package dir> is the one with package.json and dist/ (npm run build -w chem-structura first).
// It records: the files npm would publish, package.json's published fields, the names each
// entry exports when imported in Node (the entry with React and the one with the page's custom
// element are listed from their dist/*.d.ts instead), each .d.ts by hash, JS sizes, the CSS
// selectors, and which of the patent page's own Chinese sentences (found in the page's
// sources, wherever they live) are in the built JS. Chunk names carry a content hash; it is
// replaced by [hash] everywhere; the source paths in the .d.ts files' region comments are left out.
//
// Comparing allows only: a few bytes of JS size (0.5 %), a changed repository.directory, and
// CSS rules that went away (listed, for a person to check that they belong to the patent page).
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import postcss from "postcss"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
/** Where the patent page's sources are: before the move, and after it. */
const PATENT_SOURCES = ["packages/patent/src", "packages/react/src/page", "packages/drawing/editor/src/page"]
const HASH = /-[A-Za-z0-9_-]{8}(?=\.(?:js|d\.ts|js\.map)\b)/g
const stable = (text) => text.replace(HASH, "-[hash]")
/** A .d.ts as compared: chunk names stable, and without the source paths its "//#region <path>" comments name (like a sourcemap's sources, they say where a file was, not what it declares). */
const declarations = (text) => stable(text).replace(/^\/\/#region .*$/gm, "//#region")

const args = process.argv.slice(2)
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
if (!args[0] || args[0].startsWith("--")) throw new Error("usage: node scripts/dist-fingerprint.mjs <package dir> [--out file | --against file] [--dump dir]")
const pkgDir = resolve(args[0])
const dist = join(pkgDir, "dist")
if (!existsSync(dist)) throw new Error(`${dist} does not exist: build the package first`)

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}
const rel = (path) => path.slice(dist.length + 1)

/** The names an .d.ts file exports, from its last export statements (what the entry offers a TypeScript user). */
function declared(text) {
  const names = new Set()
  for (const match of text.matchAll(/export\s*\{([^}]*)\}/g))
    for (const item of match[1].split(",")) {
      const name = item.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()
      if (name) names.add(item.trim().startsWith("type ") ? `type ${name}` : name)
    }
  for (const match of text.matchAll(/export\s+(?:declare\s+)?(?:const|function|class|interface|type|enum)\s+(\w+)/g)) names.add(match[1])
  return [...names].sort()
}

const files = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: pkgDir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))[0].files
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"))

const entries = {}
for (const [key, file] of [[".", "index"], ["./core", "core"], ["./chem", "chem"]]) {
  try {
    entries[key] = Object.keys(await import(pathToFileURL(join(dist, `${file}.js`)).href)).sort()
  } catch (error) {
    entries[key] = { importFailed: String(error.message).split("\n")[0] }
  }
}
entries["./standalone (declared)"] = declared(readFileSync(join(dist, "standalone.d.ts"), "utf8"))
entries["./(declared)"] = declared(readFileSync(join(dist, "index.d.ts"), "utf8"))

const dts = {}
const js = {}
const dump = flag("--dump")
for (const file of walk(dist)) {
  const name = stable(rel(file))
  if (file.endsWith(".d.ts")) {
    const text = declarations(readFileSync(file, "utf8"))
    dts[name] = createHash("sha256").update(text).digest("hex").slice(0, 16)
    if (dump) {
      mkdirSync(dirname(join(dump, name)), { recursive: true })
      writeFileSync(join(dump, name), text)
    }
  } else if (file.endsWith(".js")) js[name] = statSync(file).size
}

const selectors = new Set()
postcss.parse(readFileSync(join(dist, "style.css"), "utf8")).walkRules((rule) => {
  if (rule.parent?.type === "atrule" && /keyframes$/.test(rule.parent.name)) return
  const context = rule.parent?.type === "atrule" ? `@${rule.parent.name} ${rule.parent.params} ` : ""
  for (const selector of rule.selectors) selectors.add(context + selector)
})

/** The patent page's own sentences: runs of four or more Chinese characters in its sources. */
function patentSentences() {
  const dir = PATENT_SOURCES.map((path) => join(ROOT, path)).find((path) => existsSync(path))
  if (!dir) return { dir: null, found: [] }
  const sentences = new Set()
  for (const file of walk(dir).filter((path) => /\.tsx?$/.test(path)))
    for (const match of readFileSync(file, "utf8").matchAll(/[一-鿿]{4,}/g)) sentences.add(match[0])
  const built = walk(dist).filter((path) => path.endsWith(".js") && !path.endsWith("chem-structura.iife.js")).map((path) => readFileSync(path, "utf8")).join("\n")
  return { count: sentences.size, found: [...sentences].filter((sentence) => built.includes(sentence)).sort() }
}

const fingerprint = {
  name: pkg.name,
  version: pkg.version,
  published: files.map((file) => stable(file.path)).sort(),
  packageJson: {
    exports: pkg.exports,
    files: pkg.files,
    peerDependencies: pkg.peerDependencies,
    dependencies: pkg.dependencies,
    sideEffects: pkg.sideEffects,
    publishConfig: pkg.publishConfig,
    jsdelivr: pkg.jsdelivr,
    unpkg: pkg.unpkg,
    type: pkg.type,
    repositoryDirectory: pkg.repository?.directory,
  },
  entries,
  dts,
  js,
  css: { bytes: statSync(join(dist, "style.css")).size, selectors: [...selectors].sort() },
  patentSentencesInBuiltJs: patentSentences().found,
}

const out = flag("--out")
const against = flag("--against")
if (out) {
  writeFileSync(out, `${JSON.stringify(fingerprint, null, 2)}\n`)
  console.log(`wrote ${out}: ${fingerprint.published.length} published files, ${Object.keys(js).length} JS files, ${selectors.size} CSS selectors`)
}
if (against) {
  const before = JSON.parse(readFileSync(against, "utf8"))
  const problems = []
  const notes = []
  const same = (label, a, b) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) problems.push(`${label} differs:\n  before ${JSON.stringify(a)?.slice(0, 600)}\n  after  ${JSON.stringify(b)?.slice(0, 600)}`)
  }
  same("name and version", [before.name, before.version], [fingerprint.name, fingerprint.version])
  same("the files npm would publish", before.published, fingerprint.published)
  const { repositoryDirectory: was, ...restBefore } = before.packageJson
  const { repositoryDirectory: now, ...restAfter } = fingerprint.packageJson
  same("package.json's published fields", restBefore, restAfter)
  if (was !== now) notes.push(`repository.directory: ${was} → ${now}`)
  same("the names each entry exports", before.entries, fingerprint.entries)
  same("the .d.ts files (by hash, chunk names stable)", before.dts, fingerprint.dts)
  same("the JS files", Object.keys(before.js).sort(), Object.keys(fingerprint.js).sort())
  for (const [file, size] of Object.entries(before.js)) {
    const next = fingerprint.js[file]
    if (next != null && Math.abs(next - size) / size > 0.005) problems.push(`${file}: ${size} → ${next} bytes (more than 0.5 %)`)
    else if (next != null && next !== size) notes.push(`${file}: ${size} → ${next} bytes`)
  }
  same("the patent page's sentences found in the built JS", before.patentSentencesInBuiltJs, fingerprint.patentSentencesInBuiltJs)
  const old = new Set(before.css.selectors)
  const added = fingerprint.css.selectors.filter((selector) => !old.has(selector))
  const now2 = new Set(fingerprint.css.selectors)
  const removed = before.css.selectors.filter((selector) => !now2.has(selector))
  if (added.length) problems.push(`style.css has ${added.length} selectors it did not have:\n  ${added.slice(0, 20).join("\n  ")}`)
  if (removed.length) notes.push(`style.css lost ${removed.length} selectors (to be checked as the patent page's alone):\n    ${removed.slice(0, 200).join("\n    ")}`)
  for (const note of notes) console.log(`note: ${note}`)
  if (problems.length) {
    for (const problem of problems) console.error(`✖ ${problem}`)
    process.exit(1)
  }
  console.log("✔ the package is the same as the baseline (notes above are the allowed differences)")
}
if (!out && !against) console.log(JSON.stringify(fingerprint, null, 2))
