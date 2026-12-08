import assert from "node:assert/strict"
import test from "node:test"
import type { Op } from "@structura/core/ops"
import type { Variable } from "@structura/markush"
import { build, label } from "@structura/testkit"
import { variableEdits } from "../../src/page/variableEdits.ts"

// The edits a variable's list takes, as the ops the workspace runs for them (each undoable on its own).

type Call = { ops: Op[]; options?: { keepSelection?: boolean } }
function edits(name: string, variables: Record<string, Variable> | undefined) {
  const calls: Call[] = []
  const run = ((ops: Op[], options?: Call["options"]) => void calls.push({ ops, options })) as never
  return { calls, edit: variableEdits(name, variables, run) }
}
const KEEP = { keepSelection: true }
const set = (name: string, ...texts: string[]): Op => ({ op: "set_variable", name, alternatives: texts.map(label) })

test("adding an alternative to the list saves the longer list; one the list has already changes nothing", () => {
  const { calls, edit } = edits("R1", { R1: { alternatives: [label("H"), label("Me")] } })
  edit.add(label("F"))
  edit.add(label("H"))
  assert.deepEqual(calls, [{ ops: [set("R1", "H", "Me", "F")], options: KEEP }])
})

test("replacing and removing an alternative by its place; removing the last takes the definition away", () => {
  const { calls, edit } = edits("R1", { R1: { alternatives: [label("H"), label("Me")] } })
  edit.replace(1, label("Et"))
  edit.remove(0)
  assert.deepEqual(calls, [
    { ops: [set("R1", "H", "Et")], options: KEEP },
    { ops: [set("R1", "Me")], options: KEEP },
  ])
  const single = edits("R1", { R1: { alternatives: [label("H")] } })
  single.edit.remove(0)
  assert.deepEqual(single.calls, [{ ops: [{ op: "remove_variable", name: "R1" }], options: KEEP }])
})

test("an empty list has nothing to take away when the variable was never defined", () => {
  const { calls, edit } = edits("R1", undefined)
  edit.save([])
  assert.deepEqual(calls, [])
  edit.save([label("H")])
  assert.deepEqual(calls, [{ ops: [set("R1", "H")], options: KEEP }])
})

test("sharing another variable's list; sharing none copies the shared list as the variable's own, or drops it if empty", () => {
  const shared = edits("R2", { R1: { alternatives: [label("H"), label("Cl")] }, R2: { sameAs: "R1" } })
  shared.edit.share("R1")
  shared.edit.share("")
  assert.deepEqual(shared.calls, [
    { ops: [{ op: "set_variable", name: "R2", sameAs: "R1" }], options: KEEP },
    { ops: [set("R2", "H", "Cl")], options: KEEP },
  ])
  const nothing = edits("R2", undefined)
  nothing.edit.share("")
  assert.deepEqual(nothing.calls, [{ ops: [{ op: "remove_variable", name: "R2" }], options: KEEP }])
})

test("typed text adds what it means, and gives back the words that mean nothing", () => {
  const { calls, edit } = edits("R1", { R1: { alternatives: [label("H")] } })
  assert.deepEqual(edit.addText("H, Cl, 单键"), [], "H is there already; the rest are added")
  assert.deepEqual(calls[0].ops, [{ op: "set_variable", name: "R1", alternatives: [label("H"), label("Cl"), { kind: "bond" }] }])
  const rejected = edits("R1", undefined)
  assert.deepEqual(rejected.edit.addText("Zzq"), ["Zzq"])
  assert.deepEqual(rejected.calls, [], "nothing was added, so nothing is run")
})

test("capturing a piece of the canvas runs one step; a refusal says why and runs nothing", () => {
  const mol = build([
    { op: "add_atom", el: "C", as: "a" },
    { op: "add_atom", el: "O", to: "a" },
    { op: "place_atom", el: "C", at: { x: 400, y: 0 } },
    { op: "label", atom: 3, text: "*" },
    { op: "add_atom", el: "N", to: 3 },
  ]).molecule
  const { calls, edit } = edits("R1", undefined)
  assert.equal(edit.capture(mol, []), "先在画布上选中画好的片段。")
  assert.ok(edit.capture(mol, [1]), "an atom still bonded to the rest of the drawing is refused")
  assert.ok(edit.capture(mol, [1, 2]), "a piece with no * to join by is refused")
  assert.equal(calls.length, 0)
  assert.equal(edit.capture(mol, [3, 4]), null)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options, undefined, "one undoable step, the selection not kept")
  assert.deepEqual(calls[0].ops.map((op) => op.op), ["set_variable", "remove"])
})

test("a piece drawn in the sketch pad is added, or put in place of the drawn one keeping its name and sites", () => {
  const piece = build([{ op: "add_atom", el: "C", as: "a" }, { op: "add_atom", el: "N", to: "a" }]).molecule
  const named = { kind: "fragment" as const, molecule: piece, name: "我的片段" }
  const { calls, edit } = edits("R1", { R1: { alternatives: [label("H"), named] } })
  edit.saveSketch("new", piece, [])
  edit.saveSketch(1, piece, [2, 3])
  edit.saveSketch(0, piece, [])
  const alternativesOf = (call: Call) => (call.ops[0] as Extract<Op, { op: "set_variable" }> & { alternatives: unknown[] }).alternatives
  assert.deepEqual(alternativesOf(calls[0]), [label("H"), named, { kind: "fragment", molecule: piece }])
  assert.deepEqual(alternativesOf(calls[1]), [label("H"), { kind: "fragment", molecule: piece, name: "我的片段", alsoAt: [2, 3] }])
  assert.deepEqual(alternativesOf(calls[2]), [{ kind: "fragment", molecule: piece }, named], "a label had no name to keep")
})
