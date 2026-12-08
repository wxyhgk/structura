import assert from "node:assert/strict"
import test from "node:test"
import initRDKitModule from "@rdkit/rdkit"
import { build } from "@structura/testkit"
import { inSlices, SLICE_MS } from "../../src/page/asyncSlices.ts"
import { DEFAULT_GENERATION, generationOf } from "../../src/page/generation.ts"
import { canonicalIdentity, canonicalSmiles } from "../../src/page/identity.ts"
import { DEFAULT_LIMIT } from "../../src/page/progressText.ts"
import { containsQuery, readQuery } from "../../src/page/structureMatch.ts"

const rdkit = await initRDKitModule()
const spin = (ms: number) => {
  const end = performance.now() + ms
  while (performance.now() < end);
}

test("inSlices: every item handled in order, true; nothing to do is true at once", async () => {
  const seen: number[] = []
  assert.equal(await inSlices([1, 2, 3], (item) => void seen.push(item)), true)
  assert.deepEqual(seen, [1, 2, 3])
  assert.equal(await inSlices([], () => assert.fail("no items")), true)
})

test("inSlices: cancelled is asked before every item; cancelling stops the run with false and keeps what was done", async () => {
  const seen: number[] = []
  assert.equal(await inSlices([1, 2, 3, 4], (item) => void seen.push(item), { cancelled: () => seen.length >= 2 }), false)
  assert.deepEqual(seen, [1, 2])
  const never: number[] = []
  assert.equal(await inSlices([1, 2], (item) => void never.push(item), { cancelled: () => true }), false)
  assert.deepEqual(never, [], "cancelled before the first item")
})

test("inSlices: a slice is cut after SLICE_MS and onSlice hears how many are done; a quick run is one slice", async () => {
  assert.equal(SLICE_MS, 12)
  const quick: number[] = []
  await inSlices([1, 2, 3], () => {}, { onSlice: (done) => void quick.push(done) })
  assert.deepEqual(quick, [3])
  const heard: number[] = []
  await inSlices([1, 2, 3, 4, 5, 6], () => spin(SLICE_MS + 2), { onSlice: (done) => void heard.push(done) })
  assert.deepEqual(heard, [1, 2, 3, 4, 5, 6], "each item took a slice")
})

test("inSlices: an item that throws ends the run with that error", async () => {
  const seen: number[] = []
  await assert.rejects(
    inSlices([1, 2, 3], (item) => {
      seen.push(item)
      if (item === 2) throw new Error("bad item")
    }),
    /bad item/,
  )
  assert.deepEqual(seen, [1, 2])
})

test("generation settings: the document's own over the defaults, whatever it leaves out", () => {
  assert.deepEqual(DEFAULT_GENERATION, { representatives: true, dedupe: true, limit: DEFAULT_LIMIT, order: "spread" })
  const drawing = build([])
  assert.deepEqual(generationOf(drawing), DEFAULT_GENERATION)
  assert.deepEqual(generationOf({ ...drawing, generation: { dedupe: false, order: "first" } }), { ...DEFAULT_GENERATION, dedupe: false, order: "first" })
  assert.deepEqual(generationOf({ ...drawing, generation: { limit: 50 } }).limit, 50)
})

test("canonicalSmiles: a SMILES in its canonical form, or null where RDKit cannot read it", () => {
  const canonical = canonicalSmiles(rdkit)
  assert.equal(canonical("OC1=CC=CC=C1"), "Oc1ccccc1")
  assert.equal(canonical("c1ccccc1O"), "Oc1ccccc1", "the same compound from another spelling")
  assert.equal(canonical("c1ccc("), null)
  assert.equal(canonical("not smiles"), null)
})

test("canonicalIdentity: one answer per molecule, remembered; a molecule RDKit cannot read is null, not an error", () => {
  const phenol = build([{ op: "add_ring", at: { x: 0, y: 0 }, kind: "benzene" }, { op: "add_atom", el: "O", to: 1 }]).molecule
  const identity = canonicalIdentity(rdkit)
  assert.equal(identity(phenol), "Oc1ccccc1")
  // Remembered per molecule: another RDKit asked about the same molecule gets the same answer without reading it.
  const refusing = { get_mol: () => assert.fail("asked again") } as unknown as typeof rdkit
  assert.equal(canonicalIdentity(refusing)(phenol), "Oc1ccccc1")
  const overvalent = build([{ op: "add_atom", el: "C" }, ...[1, 2, 3, 4, 5].map(() => ({ op: "add_atom", el: "C", to: 1 }) as const)]).molecule
  assert.equal(identity(overvalent), null)
  assert.equal(identity(overvalent), null, "and that is remembered too")
})

test("structure search: a query RDKit reads is matched; a compound it cannot read is null, not false", () => {
  const phenol = build([{ op: "add_ring", at: { x: 0, y: 0 }, kind: "benzene" }, { op: "add_atom", el: "O", to: 1 }]).molecule
  const overvalent = build([{ op: "add_atom", el: "C" }, ...[1, 2, 3, 4, 5].map(() => ({ op: "add_atom", el: "C", to: 1 }) as const)]).molecule
  const query = readQuery(rdkit, "c1ccccc1")!
  try {
    assert.equal(containsQuery(rdkit, query, phenol), true)
    assert.equal(containsQuery(rdkit, query, overvalent), null)
  } finally {
    query.delete()
  }
  const methyl = readQuery(rdkit, "[CH3]")!
  try {
    assert.equal(containsQuery(rdkit, methyl, phenol), false)
  } finally {
    methyl.delete()
  }
})
