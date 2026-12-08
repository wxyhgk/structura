import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import * as chem from "../src/chem.ts"
import * as core from "../src/core.ts"

// The names each entry of the published package offers, pinned: moving the files behind them
// must not add, drop or rename one. (An entry's types are marked `type`.)

/** The names a source file exports, read from its `export { … }` and `export type { … }` lines, an alias counting as the new name. */
function exportedNames(file: string): string[] {
  const names = new Set<string>()
  const text = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8")
  for (const match of text.matchAll(/^export\s+(type\s+)?\{([^}]*)\}/gm))
    for (const item of match[2].split(",")) {
      const trimmed = item.trim()
      if (!trimmed) continue
      const isType = match[1] != null || trimmed.startsWith("type ")
      const name = trimmed.replace(/^type\s+/, "").split(/\s+as\s+/).pop()!
      names.add(isType ? `type ${name}` : name)
    }
  return [...names].sort()
}

test("chem-structura/core offers these names", () => {
  assert.deepEqual(Object.keys(core).sort(), [
    "applyOps",
    "displayFormula",
    "drawingCdxml",
    "drawingFromMolfile",
    "drawingMolfile",
    "drawingSvg",
    "elementalAnalysis",
    "emptyDrawing",
    "enumerate",
    "enumerationSdf",
    "exactMass",
    "isDocument",
    "librarySize",
    "molecularWeight",
    "netCharge",
    "plainFormula",
    "readDocument",
    "readMolfile",
    "readSdf",
    "toDocument",
    "toMolfile",
    "toSdf",
    "validateDrawing",
  ])
})

test("chem-structura/chem offers these names", () => {
  assert.deepEqual(Object.keys(chem).sort(), [
    "BOND_LENGTH",
    "addRing",
    "attachRing",
    "expandGroup",
    "findRings",
    "fuseRing",
    "growBond",
    "kekulize",
    "moleculeFromMolfile",
    "moleculeFromSmiles",
    "moleculeSvg",
    "relax",
    "ringMembership",
    "sideBySide",
    "toMolfile",
    "untangleGroups",
  ])
})

test("chem-structura offers the editor, the template stores and configureRDKit, with these types", () => {
  assert.deepEqual(
    exportedNames("index.ts"),
    ["Editor", "StructuraEditor", "configureRDKit", "httpTemplateStore", "memoryTemplateStore", "type EditorFile", "type EditorHandle", "type EditorProps", "type EditorUi", "type EnumerateOptions", "type Enumeration", "type Layout", "type OnFile", "type Op", "type RDKitOptions", "type RecognizeStructure", "type RunResult", "type Selection", "type TemplateStore", "type Theme"].sort(),
  )
})

test("chem-structura/standalone offers mount, edit, <chem-molecule>, the editor's options and the same chemistry as /core", () => {
  const names = exportedNames("standalone.ts")
  assert.deepEqual(names.filter((name) => !name.startsWith("type ")), [
    "applyOps",
    "configureRDKit",
    "defineMoleculeElement",
    "displayFormula",
    "drawingCdxml",
    "drawingFromMolfile",
    "drawingMolfile",
    "drawingSvg",
    "edit",
    "elementalAnalysis",
    "emptyDrawing",
    "enumerate",
    "enumerationSdf",
    "exactMass",
    "httpTemplateStore",
    "isDocument",
    "librarySize",
    "memoryTemplateStore",
    "molecularWeight",
    "mount",
    "netCharge",
    "plainFormula",
    "readDocument",
    "readMolfile",
    "readSdf",
    "toDocument",
    "toMolfile",
    "toSdf",
    "validateDrawing",
  ])
  assert.deepEqual(names.filter((name) => name.startsWith("type ")), [
    "type Arrow",
    "type Atom",
    "type Bond",
    "type Bracket",
    "type Drawing",
    "type EditOptions",
    "type Edited",
    "type EditorFile",
    "type EditorHandle",
    "type EditorProps",
    "type EditorUi",
    "type EnumerateOptions",
    "type Enumeration",
    "type ExportOptions",
    "type Layout",
    "type LibrarySize",
    "type MolRecord",
    "type Molecule",
    "type MoleculeChange",
    "type MoleculeElement",
    "type MountOptions",
    "type MountedEditor",
    "type OnFile",
    "type Op",
    "type OpsResult",
    "type Problem",
    "type RDKitOptions",
    "type RecognizeStructure",
    "type RunResult",
    "type Selection",
    "type StructureProblem",
    "type SvgLook",
    "type TemplateStore",
  ])
})

test("the 通式 page is not part of the published package: the entries name nothing of it", () => {
  for (const file of ["index.ts", "core.ts", "chem.ts", "standalone.ts"]) {
    const text = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8")
    assert.doesNotMatch(text, /MarkushEditor|markushPage|\/page\//, file)
  }
})
