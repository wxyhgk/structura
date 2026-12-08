import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import type { ConfigEnv, Plugin, UserConfig, UserConfigFnObject } from "vite"
import config from "../vite.config.ts"

// How the site is served and built, as vite.config.ts says it: which pages, which servers'
// plugins, what is proxied to the backend, how the workspace packages are found.

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const env = (mode = "development"): ConfigEnv => ({ mode, command: "serve", isSsrBuild: false, isPreview: false })
const resolved = (mode?: string): UserConfig => (config as UserConfigFnObject)(env(mode))

test("the plugins: the API under the base first, then React, Tailwind, and the server's AI and Word", () => {
  const plugins = (resolved().plugins as Plugin[]).flat().filter(Boolean)
  const names = plugins.map((plugin) => plugin.name)
  assert.equal(names[0], "structura-api-under-base")
  assert.ok(names.includes("structura-ai"))
  assert.ok(names.includes("structura-word"))
  assert.ok(names.some((name) => name.includes("react")), "the React plugin")
  assert.ok(names.some((name) => name.includes("tailwind")), "the Tailwind plugin")
  assert.ok(names.indexOf("structura-ai") < names.indexOf("structura-word"))
})

type Middleware = (request: { url?: string }, response: unknown, next: () => void) => void
/** Starts the first plugin's dev server hook against a server at `base`, and returns what the page's request becomes. */
function through(base: string, url: string): string | undefined {
  const plugin = (resolved().plugins as Plugin[]).flat().filter(Boolean)[0] as Plugin & { configureServer(server: unknown): void }
  const used: Middleware[] = []
  plugin.configureServer({ config: { base }, middlewares: { use: (handle: Middleware) => used.push(handle) } })
  const request = { url }
  for (const handle of used) handle(request, {}, () => {})
  return request.url
}

test("under another base the API's address is answered as /api/…, and at / nothing is touched", () => {
  assert.equal(through("/retainnote-apps/structura/", "/retainnote-apps/structura/api/fill"), "/api/fill")
  assert.equal(through("/retainnote-apps/structura/", "/retainnote-apps/structura/api/templates?x=1"), "/api/templates?x=1")
  assert.equal(through("/retainnote-apps/structura/", "/retainnote-apps/structura/markush.html"), "/retainnote-apps/structura/markush.html", "a page is not the API")
  assert.equal(through("/retainnote-apps/structura/", "/api/fill"), "/api/fill")
  assert.equal(through("/", "/api/fill"), "/api/fill")
})

test("the workspace packages are used from their sources, and the site's own imports are found", () => {
  const { conditions, alias } = resolved().resolve ?? {}
  assert.deepEqual(conditions?.slice(0, 1), ["structura-source"])
  assert.equal((alias as Record<string, string>)["@"], resolve(ROOT, "src"))
})

test("the 通式 page's package resolves to the page's entry, which the site's MarkushApp imports by that name", () => {
  const aliases = (resolved().resolve?.alias ?? {}) as Record<string, string>
  const entry = aliases["@structura/markush-page"] ?? fileURLToPath(import.meta.resolve("@structura/markush-page"))
  assert.ok(existsSync(entry), entry)
  const text = readFileSync(entry, "utf8")
  assert.match(text, /export \{ MarkushEditor, type MarkushEditorProps \}/)
  assert.match(text, /export type \{ FillVariables \}/)
  assert.match(text, /export type \{ WordExport \}/)
  assert.match(readFileSync(join(ROOT, "src/MarkushApp.tsx"), "utf8"), /from "@structura\/markush-page"/)
})

test("the site has its drawing page and its 通式 page as separate entries", () => {
  const input = resolved().build?.rollupOptions?.input as Record<string, string>
  assert.equal(input.main, resolve(ROOT, "index.html"))
  assert.equal(input.markush, resolve(ROOT, "markush.html"))
  for (const page of Object.values(input)) assert.ok(existsSync(page), page)
})

test("the template library and its health check go to the backend, on its port; its environment can move the port", () => {
  const before = process.env.STRUCTURA_BACKEND_PORT
  try {
    delete process.env.STRUCTURA_BACKEND_PORT
    assert.deepEqual(resolved().server?.proxy, { "/api/templates": "http://127.0.0.1:25174", "/api/health": "http://127.0.0.1:25174" })
    process.env.STRUCTURA_BACKEND_PORT = "30001"
    assert.deepEqual(resolved().server?.proxy, { "/api/templates": "http://127.0.0.1:30001", "/api/health": "http://127.0.0.1:30001" })
  } finally {
    if (before == null) delete process.env.STRUCTURA_BACKEND_PORT
    else process.env.STRUCTURA_BACKEND_PORT = before
  }
})

test("agents' worktrees under .claude/ do not reload the site", () => {
  assert.deepEqual(resolved().server?.watch?.ignored, ["**/.claude/**"])
})
