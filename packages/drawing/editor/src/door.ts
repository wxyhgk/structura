// The drawing page's door for the 通式 (patent) page, with doorUi.ts: everything the 通式 page
// takes from the drawing page, and nothing else. The 通式 page builds on the editor (its frame,
// the canvas and palette for small sketches, dialogs, the RDKit loader, the template library…)
// but reaches it only through these two files, so what it depends on is written down in one
// place. This half holds what runs anywhere, Node included (the page's logic is tested there);
// doorUi.ts holds the components.
//
// Only re-exports: the page must get the very modules the editor uses (the overlay, save and
// layout contexts, the theme, the RDKit set up by configureRDKit), never copies. Not an entry
// of the published package.

// The theme.
export { darkColor, usePaint } from "./components/theme.ts"

// Typing and overlays, as the editor's shortcuts expect them.
export { composing } from "./editor/input/ime.ts"
export { useOverlayMark } from "./editor/input/overlays.ts"

// Drawing molecules, as the editor draws them.
export { drawOptions } from "./headless/drawOptions.ts"

// The browser, files and RDKit.
export { failure } from "./editor/browser.ts"
export { type Save, useSave } from "./editor/save.ts"
export { svgToPng } from "./editor/clipboardImage.ts"
export { loadRDKit } from "./editor/rdkit.ts"

// The template library.
export { OFFLINE_NOTE, type Templates } from "./editor/templates/useTemplates.ts"

// The editor's size (full, compact, mini).
export { useLayoutContext } from "./editor/shell/layout.ts"

// The canvas's state and the palette's slot, for the small sketch pads.
export { canvasSlice } from "./editor/canvas/slice.ts"
export { usePadSlot } from "./editor/palette/padSlot.ts"

// Attachment shapes and bracket counts, as the editor's menus name them.
export { CUSTOM_HINT, SHAPE_NAMES, shapeChoices } from "./editor/markush/attachmentShapes.ts"
export { bracketCountOf, type CountDraft } from "./editor/markush/bracketCount.ts"

// The editing engine: the same rules the editor runs on.
export type { Run, Viewport } from "@structura/engine"
export { captureOps, command, createEditor, createViewport, keyOf, pickSite, routeKey, sitesOf, sitesProblem, sitesShown, sketchedPiece } from "@structura/engine"
