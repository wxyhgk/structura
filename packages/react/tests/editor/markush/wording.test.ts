import assert from "node:assert/strict"
import test from "node:test"
import type { Alternative, Choice, Proviso, RepeatSkip, RepeatStraddle, RingClosure } from "@structura/markush"
import { BRIDGE_NAMES, CLASS_NAMES, choiceName, closureText, describeAlternative, provisoText, repeatSkipText, repeatStraddleText } from "../../../src/editor/markush/describe.ts"
import { variableNames } from "../../../src/editor/markush/variableNames.ts"
import { build, label } from "@structura/testkit"

// The generic-formula wording that the 通式 page, the exports and the editor all print: pinned
// before the files that hold it move, so that where they live may change and what they say may not.

test("every class and every bridge has a Chinese name", () => {
  assert.deepEqual(CLASS_NAMES, {
    alkyl: "烷基",
    alkenyl: "烯基",
    alkynyl: "炔基",
    cycloalkyl: "环烷基",
    heterocycloalkyl: "杂环烷基",
    aryl: "芳基",
    heteroaryl: "杂芳基",
    alkoxy: "烷氧基",
    aryloxy: "芳氧基",
    silyl: "甲硅烷基",
    amino: "氨基",
    arylene: "亚芳基",
    heteroarylene: "亚杂芳基",
  })
  assert.deepEqual(BRIDGE_NAMES, {
    "p-phenylene": "对亚苯基",
    "m-phenylene": "间亚苯基",
    "4,4'-biphenylene": "4,4′-联亚苯基",
    "2,5-pyridinediyl": "2,5-亚吡啶基",
  })
})

test("a class with one end of its size open reads as from–to, the other end left open as ∞ or 1", () => {
  assert.equal(describeAlternative({ kind: "class", class: "alkyl", min: 3 }), "取代或未取代的(C3–C∞)烷基")
  assert.equal(describeAlternative({ kind: "class", class: "alkyl", max: 6 }), "取代或未取代的(C1–C6)烷基")
  assert.equal(describeAlternative({ kind: "class", class: "aryl" }), "取代或未取代的芳基", "no size, no brackets")
  assert.equal(describeAlternative({ kind: "class", class: "alkyl", substituted: true }), "取代的烷基")
})

test("a class that must carry groups says how many and which", () => {
  const one: Alternative = { kind: "class", class: "aryl", substituents: { from: ["F", "Cl"], min: 1, max: 1 } }
  assert.equal(describeAlternative(one), "取代或未取代的芳基（被 1 个 F、Cl 取代）")
  const some: Alternative = { kind: "class", class: "alkyl", max: 4, substituents: { from: ["OH"], min: 0, max: 2 } }
  assert.equal(describeAlternative(some), "取代或未取代的(C1–C4)烷基（被 0–2 个 OH 取代）")
})

test("a drawn piece is named by its name, or by its formula; one that fits several sites says how many", () => {
  const piece = build([{ op: "add_atom", el: "C" }, { op: "add_atom", el: "O", to: 1 }]).molecule
  assert.equal(describeAlternative({ kind: "fragment", molecule: piece, name: "甲氧基片段" }), "甲氧基片段")
  assert.match(describeAlternative({ kind: "fragment", molecule: piece }), /^片段 CH/)
  assert.equal(describeAlternative({ kind: "fragment", molecule: piece, name: "X", alsoAt: [3, 4] }), "X（3 个位点）")
})

test("a representative label is named in Chinese, any other label is itself; the rest read as alternatives", () => {
  assert.equal(choiceName({ kind: "label", text: "2-Pyridyl" }), "2-吡啶基")
  assert.equal(choiceName({ kind: "label", text: "Me" }), "甲基")
  assert.equal(choiceName({ kind: "label", text: "OMe" }), "甲氧基")
  assert.equal(choiceName({ kind: "label", text: "XYZ" }), "XYZ")
  assert.equal(choiceName({ kind: "bond" } satisfies Choice), "单键")
  assert.equal(choiceName({ kind: "bridge", name: "m-phenylene" }), "间亚苯基")
})

test("a proviso reads as the claim would say it", () => {
  const combination: Proviso = { kind: "combination", when: [{ name: "R1", is: [label("H")] }, { name: "R2", is: [label("H"), label("Me")] }] }
  assert.equal(provisoText(combination), "排除：R1 = H 且 R2 = H 或 Me")
  assert.equal(provisoText({ kind: "compound", smiles: "c1ccccc1" }), "排除化合物：c1ccccc1")
  assert.equal(provisoText({ kind: "compound", smiles: "CC", note: "ignored" }), "排除化合物：CC", "the note is not part of the sentence")
})

test("a ring closure reads as 'A 与 B 可一起成环：…'", () => {
  const closure: RingClosure = { a: "R1", b: "R2", ring: [label("CH2CH2"), { kind: "bond" }] }
  assert.equal(closureText(closure), "R1 与 R2 可一起成环：CH2CH2、单键")
})

test("a repeat unit that was not written out, and an attachment that straddles one, say why", () => {
  const skip: RepeatSkip = { name: "n", bracket: 1, crossing: 3 }
  assert.equal(repeatSkipText(skip), "重复单元 [ … ]n 要正好有两根键穿过括号（首尾各一根），现在是 3 根，所以没有按 n 展开，只按画的样子算一次。")
  const straddle: RepeatStraddle = { name: "m", bracket: 1, atom: 5, attachment: "R3" }
  assert.equal(repeatStraddleText(straddle), "R3 的可变连接跨在重复单元 [ … ]m 的括号内外（它和候选位置要全在括号里才随单元复制），所以不随 m 复制，只按画的样子接在第一份上。")
})

test("variableNames: placeholders on the drawing first, then defined ones, then those inside pieces", () => {
  const drawing = build([
    { op: "add_ring", at: { x: 0, y: 0 }, kind: "benzene" },
    { op: "add_atom", el: "C", to: 1, as: "r" },
    { op: "label", atom: "r", text: "R1" },
    { op: "set_variable", name: "R9", alternatives: [label("H")] },
  ])
  const found = variableNames(drawing.molecule, drawing.variables, drawing.attachments)
  assert.deepEqual(found.onDrawing, ["R1"])
  assert.deepEqual(found.names, ["R1", "R9"])
  assert.equal(found.nested.size, 0)
  assert.equal(found.linkers.size, 0)
  assert.equal(found.siteOf("R1"), "end")
  assert.equal(found.siteOf("nowhere"), "end", "a name nothing uses is an end of a branch")
})

test("variableNames: a placeholder inside a variable's piece is listed, and still needs defining", () => {
  const piece = build([
    { op: "add_atom", el: "C", as: "j" },
    { op: "label", atom: "j", text: "*" },
    { op: "add_atom", el: "N", to: "j" },
    { op: "add_atom", el: "C", to: 2, as: "x" },
    { op: "label", atom: "x", text: "R5" },
  ]).molecule
  const drawing = build([
    { op: "add_atom", el: "C", as: "r" },
    { op: "label", atom: "r", text: "R3" },
    { op: "set_variable", name: "R3", alternatives: [{ kind: "fragment", molecule: piece, name: "吡啶" }] },
  ])
  const found = variableNames(drawing.molecule, drawing.variables, drawing.attachments)
  assert.deepEqual(found.names, ["R3", "R5"])
  assert.deepEqual([...found.nested], ["R5"])
  assert.deepEqual(found.onDrawing, ["R3"])
})
