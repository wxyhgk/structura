import { readDocument } from "chem-structura/core"

/** What RetainNote gives a page showing a block of one of its articles (`retainnote.block`): the block's state, changed, and its picture kept. */
export type RetainNoteBlock = {
  get(): Promise<{ state: string; meta: string } | null>
  set(state: string): Promise<boolean>
  picture(data: string, type?: string): Promise<string>
}

/** How long the drawing is let be still before it is written back: one write for a gesture, not one for each step. */
export const SETTLE = 400

/**
 * What to open for the block RetainNote gave: its state as the drawing to start from (none: an
 * empty block), or why it is not opened. A block that could not be read, or whose state is not a
 * Structura document, is never opened: the editor would start empty and its first write would
 * put an empty drawing over what the block holds.
 */
export async function openBlock(block: RetainNoteBlock): Promise<{ initial?: string } | { problem: string }> {
  let asked: Awaited<ReturnType<RetainNoteBlock["get"]>>
  try {
    asked = await block.get()
  } catch (error) {
    return { problem: `没能读取这个块，没有打开，以免覆盖它原来的内容。${error instanceof Error ? `（${error.message}）` : ""}` }
  }
  const state = asked?.state.trim()
  if (!state) return {}
  const read = readDocument(state)
  return "error" in read ? { problem: `这个块里的内容不是 Structura 文档（${read.error}），没有打开，以免覆盖它。` } : { initial: state }
}

/** The drawing to write back, and how to get its picture (the editor's SVG) when the write goes out. */
type Change = { document: string; picture: () => string | undefined }

/**
 * Writes the drawing back to the block once it has been still for SETTLE ms, then keeps its
 * picture. `flush` writes what is waiting at once: when the page goes away or the editor closes,
 * so the last change is not lost with the timer. The picture is taken when the write is sent,
 * while the editor is still there.
 */
export function blockWriter(block: RetainNoteBlock, settle = SETTLE) {
  let waiting: Change | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = async () => {
    clearTimeout(timer)
    timer = undefined
    if (!waiting) return
    const { document, picture } = waiting
    waiting = undefined
    const svg = picture()
    await block.set(document)
    if (svg) await block.picture(svg, "image/svg+xml")
  }
  const report = (write: Promise<void>) => void write.catch((error) => console.error(error))
  return {
    /** The drawing as it is now, written back once it has been still for a while. */
    change(document: string, picture: () => string | undefined) {
      waiting = { document, picture }
      clearTimeout(timer)
      timer = setTimeout(() => report(flush()), settle)
    },
    /** Writes what is waiting now; nothing when nothing is. */
    flush: () => report(flush()),
  }
}
