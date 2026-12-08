import assert from "node:assert/strict"
import test, { afterEach } from "node:test"
import { composing } from "../../src/editor/input/ime.ts"
import { download } from "../../src/editor/browser.ts"
import { saveTo, type EditorFile } from "../../src/editor/save.ts"

const real = { document: Object.getOwnPropertyDescriptor(globalThis, "document") }
afterEach(() => {
  if (real.document) Object.defineProperty(globalThis, "document", real.document)
  else delete (globalThis as Record<string, unknown>).document
})

/** A page that records the files the browser was asked to download. */
function pageDownloads(): string[] {
  const saved: string[] = []
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({ style: {}, set download(name: string) { saved.push(name) }, click() {}, remove() {} }),
      body: { appendChild() {} },
    },
  })
  return saved
}

test("without a host's way to keep files, a file goes to the browser's download", () => {
  assert.equal(saveTo(), download)
  assert.equal(saveTo(undefined), download)
})

test("a host that takes files gets name, type and the bytes as a Blob, and the browser is not asked", async () => {
  const files: EditorFile[] = []
  const downloaded = pageDownloads()
  saveTo((file) => void files.push(file))("a.sdf", "text", "chemical/x-mdl-sdfile")
  assert.equal(files.length, 1)
  assert.equal(files[0].name, "a.sdf")
  assert.equal(files[0].type, "chemical/x-mdl-sdfile")
  assert.ok(files[0].data instanceof Blob)
  assert.equal(await files[0].data.text(), "text")
  assert.equal(files[0].data.type, "chemical/x-mdl-sdfile")
  assert.deepEqual(downloaded, [])
  const bytes = new Uint8Array([1, 2, 3])
  saveTo((file) => (files.push(file), true))("b.zip", bytes, "application/zip")
  assert.deepEqual([...new Uint8Array(await files[1].data.arrayBuffer())], [1, 2, 3])
  const blob = new Blob(["x"])
  saveTo((file) => void files.push(file))("c.bin", blob, "application/octet-stream")
  assert.equal(files[2].data, blob, "a Blob is handed over as it is")
  assert.deepEqual(downloaded, [])
})

test("a host that hands the file back (returns false) leaves it to the browser's download", () => {
  const downloaded = pageDownloads()
  const urls = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }
  URL.createObjectURL = () => "blob:x"
  URL.revokeObjectURL = () => {}
  try {
    saveTo(() => false)("a.csv", "x", "text/csv")
    assert.deepEqual(downloaded, ["a.csv"])
  } finally {
    URL.createObjectURL = urls.create
    URL.revokeObjectURL = urls.revoke
  }
})

test("an input method still composing owns Enter and Escape: by the event's flag, or by keyCode 229 (Safari)", () => {
  const key = (isComposing: boolean, keyCode: number) => ({ nativeEvent: { isComposing }, keyCode }) as unknown as Parameters<typeof composing>[0]
  assert.equal(composing(key(true, 13)), true)
  assert.equal(composing(key(false, 229)), true)
  assert.equal(composing(key(false, 13)), false)
})
