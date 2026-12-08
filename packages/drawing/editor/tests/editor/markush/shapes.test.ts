import assert from "node:assert/strict"
import test from "node:test"
import type { Attachment } from "@structura/markush"
import type { Bracket } from "@structura/core/types"
import { CUSTOM_HINT, SHAPE_NAMES, shapeChoices } from "../../../src/editor/markush/attachmentShapes.ts"
import { bracketCountOf } from "../../../src/editor/markush/bracketCount.ts"

test("each way of drawing a variable attachment has its name in the menu", () => {
  assert.deepEqual(SHAPE_NAMES, { line: "直线", loop: "椭圆", arc: "弧线", bracket: "括号", custom: "自定义" })
  assert.match(CUSTOM_HINT, /^自定义：/)
})

test("an attachment is offered 自动 first, 自定义 last, and 括号 only when it goes into a group bracket", () => {
  const attachment: Attachment = { atom: 7, to: [1, 2, 3] }
  assert.deepEqual(shapeChoices(attachment, undefined), [null, "line", "loop", "arc", "custom"])
  assert.deepEqual(shapeChoices(attachment, []), [null, "line", "loop", "arc", "custom"])
  const group: Bracket = { id: 1, atoms: [3, 2, 1], kind: "group" }
  assert.deepEqual(shapeChoices(attachment, [group]), [null, "line", "loop", "arc", "bracket", "custom"], "the same atoms, in any order")
  assert.deepEqual(shapeChoices(attachment, [{ ...group, atoms: [1, 2] }]), [null, "line", "loop", "arc", "custom"], "not exactly the candidates")
  assert.deepEqual(shapeChoices(attachment, [{ ...group, kind: "repeat" }]), [null, "line", "loop", "arc", "custom"], "a repeat bracket is not one")
  assert.deepEqual(shapeChoices(attachment, [{ ...group, atoms: [7, 1, 2, 3] }]), [null, "line", "loop", "arc", "custom"], "the attached atom must be outside it")
})

test("a repeat bracket's count: a lower-case letter, whole numbers from 0 up to 100, least not above most", () => {
  assert.deepEqual(bracketCountOf({ name: "n", min: "1", max: "4" }), { name: "n", min: 1, max: 4 })
  assert.deepEqual(bracketCountOf({ name: " m2' ", min: "0", max: "100" }), { name: "m2'", min: 0, max: 100 }, "the name is trimmed; a prime and two digits are allowed")
  assert.deepEqual(bracketCountOf({ name: "n", min: "3", max: "3" }), { name: "n", min: 3, max: 3 })
  for (const name of ["", "N", "nn", "n123", "1", "R1"]) assert.equal(bracketCountOf({ name, min: "1", max: "2" }), "次数的名字用一个小写字母，如 n、m", name)
  for (const [min, max] of [["", "2"], ["1", ""], [" ", "2"], ["1.5", "2"], ["a", "2"], ["1", "x"]]) assert.equal(bracketCountOf({ name: "n", min, max }), "最少和最多次数要写整数", `${min}–${max}`)
  for (const [min, max] of [["-1", "2"], ["3", "2"], ["0", "101"]]) assert.equal(bracketCountOf({ name: "n", min, max }), "次数要在 0 到 100 之间，且最少不大于最多", `${min}–${max}`)
})
