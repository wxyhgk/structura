import assert from "node:assert/strict"
import { mock, test } from "node:test"
import { emptyDrawing, toDocument } from "chem-structura/core"
import { blockWriter, openBlock, type RetainNoteBlock } from "@/blockWriter"

/** A block that records what is written to it. */
function recording(get: RetainNoteBlock["get"] = async () => null) {
  const calls: string[] = []
  const block: RetainNoteBlock = {
    get,
    set: async (state) => (calls.push(`set ${state}`), true),
    picture: async (data) => (calls.push(`picture ${data}`), "url"),
  }
  return { block, calls }
}

const settled = () => new Promise((resolve) => setImmediate(resolve))

test("a block that could not be read is not opened, so nothing is written over it", async () => {
  const opened = await openBlock(recording(() => Promise.reject(new Error("offline"))).block)
  assert.ok("problem" in opened)
  assert.match(opened.problem, /没能读取.*offline/)
})

test("a block whose state is not a Structura document is not opened", async () => {
  const opened = await openBlock(recording(async () => ({ state: "not a drawing", meta: "" })).block)
  assert.ok("problem" in opened)
  assert.match(opened.problem, /不是 Structura 文档/)
})

test("an empty block opens empty, and a block with a drawing opens it", async () => {
  assert.deepEqual(await openBlock(recording().block), {})
  assert.deepEqual(await openBlock(recording(async () => ({ state: "  ", meta: "" })).block), {})
  const document = toDocument(emptyDrawing())
  assert.deepEqual(await openBlock(recording(async () => ({ state: document, meta: "" })).block), { initial: document.trim() })
})

test("changes are written once the drawing has been still, the last of them, with its picture", async () => {
  mock.timers.enable({ apis: ["setTimeout"] })
  try {
    const { block, calls } = recording()
    let svg = "<svg>1</svg>"
    const writer = blockWriter(block, 400)
    writer.change("a", () => svg)
    mock.timers.tick(300)
    writer.change("b", () => svg)
    svg = "<svg>2</svg>"
    mock.timers.tick(399)
    assert.deepEqual(calls, [])
    mock.timers.tick(1)
    await settled()
    assert.deepEqual(calls, ["set b", "picture <svg>2</svg>"])
  } finally {
    mock.timers.reset()
  }
})

test("flush writes what is waiting at once, and only once; with nothing waiting it writes nothing", async () => {
  mock.timers.enable({ apis: ["setTimeout"] })
  try {
    const { block, calls } = recording()
    const writer = blockWriter(block, 400)
    writer.flush()
    writer.change("last", () => "<svg/>")
    writer.flush()
    await settled()
    assert.deepEqual(calls, ["set last", "picture <svg/>"])
    mock.timers.tick(1000)
    writer.flush()
    await settled()
    assert.equal(calls.length, 2)
  } finally {
    mock.timers.reset()
  }
})

test("the picture is taken when the write is sent, while the editor is still there", async () => {
  const { block, calls } = recording()
  let editor: string | undefined = "<svg>drawn</svg>"
  const writer = blockWriter(block, 400)
  writer.change("drawn", () => editor)
  writer.flush()
  editor = undefined
  await settled()
  assert.deepEqual(calls, ["set drawn", "picture <svg>drawn</svg>"])
})
