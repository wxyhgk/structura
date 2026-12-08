import assert from "node:assert/strict"
import test from "node:test"
import { readCdxml } from "@structura/core/cdxmlDocument"
import { isVariableName } from "@structura/markush"
import { build, label } from "@structura/testkit"
import { drawingCdxml, drawingCdxmlFile } from "../../src/headless/cdxml.ts"
import { drawOptions } from "../../src/headless/drawOptions.ts"

const FORMULA = build([
  { op: "add_ring", at: { x: 0, y: 0 }, kind: "benzene" },
  { op: "add_atom", el: "C", as: "r" },
  { op: "label", atom: "r", text: "R1" },
  { op: "move", atoms: ["r"], dx: 110, dy: -70 },
  { op: "set_attachment", atom: "r", to: [1, 2, 3, 4, 5, 6] },
  { op: "set_variable", name: "R1", alternatives: [label("H"), label("Cl")] },
])

test("drawOptions: raised numbers ask for variable numbers to go up, and nothing else changes", () => {
  assert.deepEqual(drawOptions(false), {})
  assert.deepEqual(drawOptions(true), { raiseNumbers: isVariableName })
  assert.equal(drawOptions(true).raiseNumbers?.("R1"), true)
  assert.equal(drawOptions(true).raiseNumbers?.("CO2Me"), false, "a formula stays low")
})

test("the ChemDraw text writes variable numbers low or raised as asked, the definitions under it either way", () => {
  const low = drawingCdxml(FORMULA, false)
  const raised = drawingCdxml(FORMULA, true)
  assert.notEqual(low, raised)
  assert.doesNotMatch(low, /face="64"/)
  assert.match(raised, /face="64">1</)
  for (const text of [low, raised]) assert.ok(text.includes(">R1 = H、Cl</s>"))
})

test("the exported file is that text with the whole document kept in a comment, and reads back as the drawing", async () => {
  const plain = drawingCdxml(FORMULA, true)
  const file = await drawingCdxmlFile(FORMULA, true)
  assert.ok(file.length > plain.length)
  assert.match(file, /<!--structura:v\d+:[^:]+:[^>]+-->\n<\/CDXML>/)
  assert.equal(file.replace(/<!--structura:[^>]*-->\n/, ""), plain)
  const back = await readCdxml(file)
  assert.ok("drawing" in back, "reason" in back ? back.error : "")
  assert.deepEqual(back.drawing.variables, FORMULA.variables)
  assert.equal(back.drawing.molecule.atoms.length, FORMULA.molecule.atoms.length)
})

test("where the browser cannot compress, the file is the plain ChemDraw text", async () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, "CompressionStream")!
  Object.defineProperty(globalThis, "CompressionStream", {
    configurable: true,
    value: class {
      constructor() {
        throw new Error("unsupported")
      }
    },
  })
  try {
    assert.equal(await drawingCdxmlFile(FORMULA, false), drawingCdxml(FORMULA, false))
  } finally {
    Object.defineProperty(globalThis, "CompressionStream", real)
  }
})
