import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./app.css"
import "chem-structura/style.css"
import "./page.css"
import rdkitWasm from "@rdkit/rdkit/RDKit_minimal.wasm?url"
import { configureRDKit } from "chem-structura"
import { BlockEditor, type StudioBlock } from "@/BlockEditor"

// The page of a ```structura block in an article of the Studio (block.html): RDKit from the app's own build.
configureRDKit({ wasmUrl: rdkitWasm })

const block = (window as unknown as { studio?: { block: StudioBlock } }).studio?.block

void (block ? block.get().catch(() => null) : Promise.resolve(null)).then((asked) =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <BlockEditor block={block} initial={asked?.state.trim() || undefined} />
    </StrictMode>,
  ),
)
