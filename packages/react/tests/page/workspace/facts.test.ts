import assert from "node:assert/strict"
import test from "node:test"
import type { Alternative } from "@structura/markush"
import { build, label } from "@structura/testkit"
import { formulaFacts } from "../../../src/page/workspace/formulaFacts.ts"
import { widerSystem } from "../../../src/page/workspace/widerSystem.ts"

const RING = { op: "add_ring", at: { x: 0, y: 0 }, kind: "benzene" } as const

test("the overview of a plain drawing has nothing to say", () => {
  assert.deepEqual(formulaFacts(build([RING])), { names: [], defined: [], undefinedNames: [], unused: [], repeats: [], skippedRepeats: [] })
})

test("variables on the drawing, defined, undefined and unused are told apart", () => {
  const drawing = build([
    RING,
    { op: "add_atom", el: "C", to: 1, as: "a" },
    { op: "label", atom: "a", text: "R1" },
    { op: "add_atom", el: "C", to: 2, as: "b" },
    { op: "label", atom: "b", text: "R2" },
    { op: "set_variable", name: "R1", alternatives: [label("H"), label("Me")] },
    { op: "set_variable", name: "R7", alternatives: [label("F")] },
  ])
  assert.deepEqual(formulaFacts(drawing), { names: ["R1", "R2", "R7"], defined: ["R1", "R7"], undefinedNames: ["R2"], unused: ["R7"], repeats: [], skippedRepeats: [] })
})

test("a placeholder inside a variable's piece counts as used, and as undefined until it has candidates", () => {
  const piece = build([
    { op: "add_atom", el: "C", as: "j" },
    { op: "label", atom: "j", text: "*" },
    { op: "add_atom", el: "N", to: "j" },
    { op: "add_atom", el: "C", to: 2, as: "x" },
    { op: "label", atom: "x", text: "R5" },
  ]).molecule
  const fragment: Alternative = { kind: "fragment", molecule: piece, name: "吡啶" }
  const drawing = build([
    { op: "add_atom", el: "C", as: "r" },
    { op: "label", atom: "r", text: "R3" },
    { op: "set_variable", name: "R3", alternatives: [fragment] },
  ])
  assert.deepEqual(formulaFacts(drawing), { names: ["R3", "R5"], defined: ["R3"], undefinedNames: ["R5"], unused: [], repeats: [], skippedRepeats: [] })
})

test("repeat units are listed by their count's name and range", () => {
  const drawing = build([
    { op: "draw_chain", points: [{ x: 0, y: 0 }, { x: 35, y: -20 }, { x: 70, y: 0 }, { x: 105, y: -20 }] },
    { op: "add_bracket", atoms: [2, 3], kind: "repeat", repeat: { min: 1, max: 4, name: "n" } },
  ])
  assert.deepEqual(formulaFacts(drawing).repeats, ["n = 1–4"])
})

test("a ring system wider than the ring an attachment points into is offered whole, only when it holds those positions", () => {
  const benzene = build([RING]).molecule
  assert.deepEqual(widerSystem(benzene, { atom: 99, to: [1, 2] }), [1, 2, 3, 4, 5, 6], "the ring's own free positions, when the attachment names fewer")
  assert.equal(widerSystem(benzene, { atom: 99, to: [1, 2, 3, 4, 5, 6] }), null, "already all of them")
  assert.equal(widerSystem(build([{ op: "add_atom", el: "C" }]).molecule, { atom: 99, to: [1] }), null, "no ring")
  const naphthalene = build([RING, { op: "add_ring", bond: 1, kind: "benzene" }]).molecule
  const shared = naphthalene.bonds.find((bond) => bond.id === 1)!
  const ring = [1, 2, 3, 4, 5, 6].filter((id) => id !== shared.a && id !== shared.b)
  const wider = widerSystem(naphthalene, { atom: 99, to: ring })
  assert.equal(wider?.length, 8, "naphthalene's eight free positions, the two shared atoms taking none")
  assert.equal(widerSystem(naphthalene, { atom: 99, to: wider! }), null)
  assert.equal(widerSystem(naphthalene, { atom: 99, to: [...ring, 99] }), null, "a position outside the system is not a ring of it")
  assert.equal(widerSystem(naphthalene, { atom: 99, to: [1, 2, 3, 4, 5, 6] }), null, "the shared atoms hold no substituent, so these are not all among the free positions")
})
