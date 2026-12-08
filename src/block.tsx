import { StrictMode, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import "./app.css"
import "chem-structura/style.css"
import "./page.css"
import rdkitWasm from "@rdkit/rdkit/RDKit_minimal.wasm?url"
import { configureRDKit } from "chem-structura"
import { BlockEditor, BlockProblem } from "@/BlockEditor"
import { openBlock, type RetainNoteBlock } from "@/blockWriter"

// The page of a ```structura block in an article of RetainNote (block.html): RDKit from the app's own build.
configureRDKit({ wasmUrl: rdkitWasm })

const block = (window as unknown as { retainnote?: { block: RetainNoteBlock } }).retainnote?.block
const root = createRoot(document.getElementById("root")!)
const show = (page: ReactNode) => root.render(<StrictMode>{page}</StrictMode>)

if (!block) show(<BlockEditor />)
else void openBlock(block).then((opened) => show("problem" in opened ? <BlockProblem text={opened.problem} /> : <BlockEditor block={block} initial={opened.initial} />))
