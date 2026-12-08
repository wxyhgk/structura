import { useEffect, useRef, useState } from "react"
import { Editor, type EditorHandle } from "chem-structura"
import { recognizeOverHttp } from "@/recognizeOverHttp"
import { SETTLE, blockWriter, type RetainNoteBlock } from "@/blockWriter"

export type { RetainNoteBlock } from "@/blockWriter"

/**
 * A structure in an article of RetainNote (its ```structura block, apps/structura in the blog): drawn from the block's
 * state (a Structura document) and written back as it changes, its SVG kept as the block's picture for the blog.
 * Without RetainNote around it (`block` undefined) it is an empty drawing.
 */
export function BlockEditor({ block, initial }: { block?: RetainNoteBlock; initial?: string }) {
  const editor = useRef<EditorHandle>(null)
  const [writer] = useState(() => (block ? blockWriter(block) : null))
  // What is still waiting goes out when the page is hidden or closed, or the editor goes away.
  useEffect(() => {
    const flush = () => writer?.flush()
    const hidden = () => document.visibilityState === "hidden" && flush()
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", hidden)
    return () => {
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", hidden)
      flush()
    }
  }, [writer])
  // A block written before it had a picture (or by hand) gets one once it is drawn.
  useEffect(() => {
    if (!block || !initial) return
    const later = setTimeout(() => {
      const svg = editor.current?.getSvg()
      if (svg) void block.picture(svg, "image/svg+xml").catch(() => {})
    }, SETTLE)
    return () => clearTimeout(later)
  }, [block, initial])
  return <Editor ref={editor} initialDocument={initial} theme="auto" recognizeStructure={recognizeOverHttp} onDocumentChange={(document) => writer?.change(document, () => editor.current?.getSvg())} />
}

/** In place of the editor, when the block is not opened: why. */
export function BlockProblem({ text }: { text: string }) {
  return (
    <div role="alert" style={{ padding: 24, fontSize: 14, lineHeight: 1.6, color: "#b42318" }}>
      {text}
    </div>
  )
}
