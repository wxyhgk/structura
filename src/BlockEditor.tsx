import { useEffect, useRef } from "react"
import { Editor, type EditorHandle } from "chem-structura"
import { recognizeOverHttp } from "@/recognizeOverHttp"

/** What the Studio gives a page showing a block of one of its articles (`studio.block`): the block's state, changed, and its picture kept. */
export type StudioBlock = {
  get(): Promise<{ state: string; meta: string } | null>
  set(state: string): Promise<boolean>
  picture(data: string, type?: string): Promise<string>
}

/** How long the drawing is let be still before it is written back: one write for a gesture, not one for each step. */
const SETTLE = 400

/** The drawing's SVG kept as the block's picture (for the blog). */
async function keepPicture(block: StudioBlock | undefined, editor: EditorHandle | null) {
  const svg = editor?.getSvg()
  if (block && svg) await block.picture(svg, "image/svg+xml")
}

/**
 * A structure in an article of the Studio (its ```structura block, apps/structura in the blog): drawn from the block's
 * state (a Structura document) and written back as it changes, its SVG kept as the block's picture for the blog.
 * Without a Studio around it (`block` undefined) it is an empty drawing.
 */
export function BlockEditor({ block, initial }: { block?: StudioBlock; initial?: string }) {
  const editor = useRef<EditorHandle>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // A block written before it had a picture (or by hand) gets one once it is drawn.
  useEffect(() => {
    if (!initial) return
    const later = setTimeout(() => void keepPicture(block, editor.current).catch(() => {}), SETTLE)
    return () => clearTimeout(later)
  }, [block, initial])
  const onDocumentChange = (document: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if (!block) return
      void block
        .set(document)
        .then(() => keepPicture(block, editor.current))
        .catch((error) => console.error(error))
    }, SETTLE)
  }
  return <Editor ref={editor} initialDocument={initial} theme="auto" recognizeStructure={recognizeOverHttp} onDocumentChange={onDocumentChange} />
}
