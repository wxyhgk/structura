import assert from "node:assert/strict"
import test from "node:test"
import initRDKitModule from "@rdkit/rdkit"
import { configureRDKit, loadRDKit } from "../../src/editor/rdkit.ts"

// One RDKit per page: the module a host lends is the one everything gets, and a failed load is tried again.
// (The loader's state is the module's own, so this file runs its steps in order.)

test("a load that failed is tried again on the next call, with what the host lends then", async () => {
  configureRDKit({ module: Promise.reject(new Error("no wasm")) })
  await assert.rejects(loadRDKit(), /no wasm/)
  const rdkit = await initRDKitModule()
  configureRDKit({ module: rdkit })
  assert.equal(await loadRDKit(), rdkit, "the host's own module, not a second copy")
})

test("later calls share that module", async () => {
  const first = await loadRDKit()
  assert.equal(await loadRDKit(), first)
  assert.equal(await loadRDKit(), first)
})

test("configuring after RDKit started loading changes nothing and says so", async () => {
  const first = await loadRDKit()
  const warnings: unknown[][] = []
  const warn = console.warn
  console.warn = (...args: unknown[]) => void warnings.push(args)
  try {
    configureRDKit({ module: await initRDKitModule() })
  } finally {
    console.warn = warn
  }
  assert.equal(warnings.length, 1)
  assert.match(String(warnings[0][0]), /configureRDKit came after RDKit had started loading/)
  assert.equal(await loadRDKit(), first)
})
