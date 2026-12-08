// The drawing page's door for the 通式 (patent) page, its components: see door.ts. Only
// re-exports, of the editor's own components, so they share its contexts.

// The editor's frame, which the 通式 page wraps around its workspace.
export type { EditorHandle, EditorProps } from "./editor/Editor.tsx"
export { EditorFrame } from "./editor/EditorFrame.tsx"

// The guide: its pages, and links into it.
export { ALL_PAGES, HelpLink, type GuideTopic } from "./guide/index.ts"

// The UI kit.
export { Button } from "./components/ui/button.tsx"
export { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./components/ui/dialog.tsx"

// Molecules drawn small, as the editor draws them.
export { MoleculeThumb } from "./editor/common/MoleculeThumb.tsx"

// The canvas and palette, for the small sketch pads.
export { Canvas } from "./editor/canvas/Canvas.tsx"
export type { CanvasHandle } from "./editor/canvas/types.ts"
export { BoundPalette } from "./editor/palette/BoundPalette.tsx"
