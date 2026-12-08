import assert from "node:assert/strict"
import test from "node:test"
import initRDKitModule from "@rdkit/rdkit"
import type { Drawing } from "@structura/core/types"
import { enumerate } from "@structura/markush"
import { build, label } from "@structura/testkit"
import { configureRDKit } from "../../src/editor/rdkit.ts"
import { downloadCompoundTable, downloadCsv, downloadSdf, downloadSmiles, downloadTableCdxml, downloadWord, exportNote, sdfOf } from "../../src/page/exportRows.ts"
import { DEFAULT_NUMBERING, numberRows } from "../../src/page/numbering.ts"
import { rowsOf, type Row } from "../../src/page/results.ts"
import type { WordExport } from "../../src/page/wordExport.ts"
import { unzipEntries } from "../editor/zipReader.ts"

// What each download of the compound list does: the file's name and type, what it holds, and
// what it tells the user when RDKit is out of reach (offline) or cannot read a compound.

const ring = { op: "add_ring", at: { x: 0, y: 0 }, kind: "benzene" } as const
/** Benzene with R1 on a ring atom: H, Me, F. */
function formula(): Drawing {
  return build([
    ring,
    { op: "add_atom", el: "C", to: 1, as: "p" },
    { op: "label", atom: "p", text: "R1" },
    { op: "set_variable", name: "R1", alternatives: [label("H"), label("Me"), label("F")] },
  ])
}
const rows = (): Row[] => numberRows(rowsOf(enumerate(formula(), { limit: Infinity })), DEFAULT_NUMBERING)

type Saved = { name: string; contents: string | Uint8Array | Blob; type: string }
function saver(): { saved: Saved[]; save: (name: string, contents: string | Uint8Array<ArrayBuffer> | Blob, type: string) => void } {
  const saved: Saved[] = []
  return { saved, save: (name, contents, type) => void saved.push({ name, contents, type }) }
}
const asText = (contents: Saved["contents"]) => (typeof contents === "string" ? contents : new TextDecoder().decode(contents as Uint8Array))

const rdkit = await initRDKitModule()
/** The page has no way to load RDKit (offline: the wasm cannot be fetched). */
const offline = () => configureRDKit({ module: Promise.reject(new Error("offline")) })
/** Once RDKit has loaded it stays (configureRDKit then changes nothing), so every offline case comes before this. */
const online = () => configureRDKit({ module: rdkit })
const offlineAfter = async () => {
  // A failed load forgets itself on the next turn; wait for that before the next test configures again.
  await new Promise((done) => setTimeout(done, 0))
}

test("what the user is told after a download: nothing when all went well, else what is missing and for which compounds", () => {
  assert.equal(exportNote("csv", { saved: true, unreadable: [], noRdkit: false }), null)
  assert.equal(exportNote("csv", { saved: true, unreadable: [], noRdkit: true }), "RDKit 没有加载（需要联网下载）：SMILES 和 cLogP 等性质一栏是空的。")
  assert.equal(exportNote("sdf", { saved: true, unreadable: [], noRdkit: true }), "RDKit 没有加载（需要联网下载）：文件里没有 cLogP 等性质。")
  assert.equal(exportNote("smi", { saved: false, unreadable: [], noRdkit: true }), "RDKit 没有加载（需要联网下载），没法写 SMILES，没有生成文件。")
  assert.equal(exportNote("smi", { saved: true, unreadable: ["3"], noRdkit: false }), "有 1 个化合物 RDKit 读不了（3），没有写进文件。")
  assert.equal(exportNote("csv", { saved: true, unreadable: ["1", "2"], noRdkit: false }), "有 2 个化合物 RDKit 读不了（1、2），它们的 SMILES 和 cLogP 等性质一栏是空的。")
  assert.equal(exportNote("sdf", { saved: true, unreadable: ["1", "2", "3", "4", "5", "6"], noRdkit: false }), "有 6 个化合物 RDKit 读不了（1、2、3、4、5、6），它们没有 cLogP 等性质。")
  assert.equal(exportNote("sdf", { saved: true, unreadable: ["1", "2", "3", "4", "5", "6", "7"], noRdkit: false }), "有 7 个化合物 RDKit 读不了（1、2、3、4、5、6 等），它们没有 cLogP 等性质。", "more than six are cut short")
})

test("the SD records are titled and ID'd with the compound's number, then its variables; properties only when asked", () => {
  const plain = sdfOf(rows())
  assert.equal(plain.match(/\$\$\$\$/g)?.length, 3)
  assert.match(plain, /> <ID>\nC-1\n/)
  assert.match(plain, /> <R1>\nH\n/)
  assert.doesNotMatch(plain, /<Formula>/)
  const withProperties = sdfOf(rows(), true)
  assert.match(withProperties, /> <Formula>\nC6H6\n/, "formula and weight need no RDKit")
  assert.doesNotMatch(withProperties, /<cLogP>/, "RDKit's properties only once computed")
})

test("the table of compounds as ChemDraw: named after the document, `columns` to a row", () => {
  const { saved, save } = saver()
  downloadTableCdxml(save, "专利A", rows(), 2)
  assert.equal(saved.length, 1)
  assert.equal(saved[0].name, "专利A 化合物表.cdxml")
  assert.equal(saved[0].type, "chemical/x-cdxml")
  assert.match(asText(saved[0].contents), /^<\?xml[\s\S]*<CDXML/)
})

test("offline: the SD file is written without RDKit's properties and the note says so; the SMILES file is not written", async () => {
  offline()
  try {
    const sdf = saver()
    assert.deepEqual(await downloadSdf(sdf.save, "文档", rows()), { saved: true, unreadable: [], noRdkit: true })
    assert.equal(sdf.saved[0].name, "文档 展开.sdf")
    assert.equal(sdf.saved[0].type, "chemical/x-mdl-sdfile")
    assert.doesNotMatch(asText(sdf.saved[0].contents), /<cLogP>/)
    const smi = saver()
    assert.deepEqual(await downloadSmiles(smi.save, "文档", rows()), { saved: false, unreadable: [], noRdkit: true })
    assert.deepEqual(smi.saved, [])
    const csv = saver()
    assert.deepEqual(await downloadCsv(csv.save, "文档", rows()), { saved: true, unreadable: [], noRdkit: true })
    assert.equal(csv.saved[0].name, "文档 展开.csv")
    assert.equal(csv.saved[0].type, "text/csv")
    const lines = asText(csv.saved[0].contents).split("\n")
    assert.match(lines[0], /^﻿No,SMILES,Formula,MW,/)
    assert.match(lines[1], /^C-1,,C6H6,/, "the SMILES is empty without RDKit")
    const without = saver()
    await downloadCompoundTable(without.save, "文档", rows(), 3)
    const bare = JSON.parse(new TextDecoder().decode(unzipEntries(without.saved[0].contents as Uint8Array).get("manifest.json")))
    assert.deepEqual(bare.compounds.map((compound: { smiles?: string }) => "smiles" in compound), [false, false, false], "the package is made without SMILES")
  } finally {
    await offlineAfter()
  }
})

test("with RDKit: the SD file carries cLogP and the rest, the SMILES file a canonical SMILES a line, the CSV both", async () => {
  online()
  const sdf = saver()
  assert.deepEqual(await downloadSdf(sdf.save, "文档", rows()), { saved: true, unreadable: [], noRdkit: false })
  assert.match(asText(sdf.saved[0].contents), /> <cLogP>/)
  assert.match(asText(sdf.saved[0].contents), /> <TPSA>/)
  const smi = saver()
  assert.deepEqual(await downloadSmiles(smi.save, "文档", rows()), { saved: true, unreadable: [], noRdkit: false })
  assert.equal(smi.saved[0].name, "文档 展开.smi")
  assert.equal(smi.saved[0].type, "chemical/x-daylight-smiles")
  assert.deepEqual(asText(smi.saved[0].contents).trim().split("\n").map((line) => line.split(/\s+/)[0]).sort(), ["Cc1ccccc1", "Fc1ccccc1", "c1ccccc1"])
  const csv = saver()
  assert.deepEqual(await downloadCsv(csv.save, "文档", rows()), { saved: true, unreadable: [], noRdkit: false })
  const lines = asText(csv.saved[0].contents).split("\n")
  assert.match(lines[0], /No,SMILES,Formula,MW,.*cLogP/)
  assert.match(lines[1], /^C-1,c1ccccc1,C6H6,/)
})

test("a compound RDKit cannot read is named in the report; the SMILES file leaves it out and the CSV leaves its SMILES empty", async () => {
  const bad: Row = { number: 4, mol: build([{ op: "add_atom", el: "C" }, { op: "add_atom", el: "C", to: 1 }, { op: "add_atom", el: "C", to: 1 }, { op: "add_atom", el: "C", to: 1 }, { op: "add_atom", el: "C", to: 1 }, { op: "add_atom", el: "C", to: 1 }]).molecule, picks: [] }
  const smi = saver()
  const report = await downloadSmiles(smi.save, "文档", [...rows(), bad])
  assert.deepEqual(report, { saved: true, unreadable: ["4"], noRdkit: false })
  assert.equal(asText(smi.saved[0].contents).trim().split("\n").length, 3, "the three that can be read")
  const csv = saver()
  assert.deepEqual(await downloadCsv(csv.save, "文档", [...rows(), bad]), { saved: true, unreadable: ["4"], noRdkit: false })
  const last = asText(csv.saved[0].contents).trim().split("\n").at(-1)!
  assert.match(last, /^4,,/, "its line is there, with no SMILES")
})

test("the package of compounds: manifest, CSV, a CDXML each and the table, with SMILES where RDKit loads", async () => {
  const withRdkit = saver()
  await downloadCompoundTable(withRdkit.save, "文档", rows(), 3)
  assert.equal(withRdkit.saved[0].name, "文档 化合物表.zip")
  assert.equal(withRdkit.saved[0].type, "application/zip")
  const files = unzipEntries(withRdkit.saved[0].contents as Uint8Array)
  assert.deepEqual([...files.keys()], ["manifest.json", "compounds.csv", "cdxml/C-1.cdxml", "cdxml/C-2.cdxml", "cdxml/C-3.cdxml", "table.cdxml"])
  const manifest = JSON.parse(new TextDecoder().decode(files.get("manifest.json")))
  assert.deepEqual([manifest.format, manifest.version, manifest.source, manifest.columns], ["structura-compound-table", 1, "文档", 3])
  assert.deepEqual(manifest.compounds.map((compound: { smiles?: string }) => compound.smiles), ["c1ccccc1", "Cc1ccccc1", "Fc1ccccc1"])
})

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

test("导出 Word: where the host can make editable ChemDraw objects, it is handed the package and the columns", async () => {
  const made: Array<{ files: string[]; columns: number }> = []
  const host: WordExport = {
    check: async () => ({ available: true }),
    make: async (pack, { columns }) => {
      made.push({ files: [...unzipEntries(pack).keys()], columns })
      return new Blob(["docx"])
    },
  }
  const { saved, save } = saver()
  assert.deepEqual(await downloadWord(save, "文档", rows(), 2, host), { editable: true })
  assert.equal(saved[0].name, "文档 化合物表.docx")
  assert.equal(saved[0].type, DOCX)
  assert.equal(await (saved[0].contents as Blob).text(), "docx")
  assert.deepEqual(made.map((call) => call.columns), [2])
  assert.ok(made[0].files.includes("manifest.json"))
})

/** The browser's canvas, as far as drawing an SVG as a PNG goes. */
function stubCanvas(): () => void {
  const globals = ["Image", "document"] as const
  const saved = globals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const)
  const urls = { create: URL.createObjectURL, revoke: URL.revokeObjectURL }
  Object.defineProperty(globalThis, "Image", { configurable: true, value: class { src = ""; naturalWidth = 10; naturalHeight = 5; async decode() {} } })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, measureText: (text: string) => ({ width: text.length * 6 }), font: "" }), toBlob: (done: (blob: Blob) => void) => done(new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" })) }) },
  })
  URL.createObjectURL = () => "blob:x"
  URL.revokeObjectURL = () => {}
  return () => {
    for (const [name, descriptor] of saved) if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete (globalThis as Record<string, unknown>)[name]
    URL.createObjectURL = urls.create
    URL.revokeObjectURL = urls.revoke
  }
}

test("导出 Word: without a host, or when it cannot, or when it fails, the table is made of pictures, and says why not editable", async () => {
  const restore = stubCanvas()
  try {
    const none = saver()
    assert.deepEqual(await downloadWord(none.save, "文档", rows(), 3), { editable: false, reason: undefined })
    assert.equal(none.saved[0].name, "文档 化合物表.docx")
    assert.equal(none.saved[0].type, DOCX)
    const parts = unzipEntries(none.saved[0].contents as Uint8Array)
    assert.ok(parts.has("word/document.xml"))
    assert.equal([...parts.keys()].filter((name) => name.startsWith("word/media/")).length, 3)

    const unavailable = saver()
    const no: WordExport = { check: async () => ({ available: false, reason: "没有 chem2office" }), make: async () => assert.fail("not asked") }
    assert.deepEqual(await downloadWord(unavailable.save, "文档", rows(), 3, no), { editable: false, reason: "没有 chem2office" })
    assert.equal(unavailable.saved.length, 1)

    const checkFails = saver()
    const broken: WordExport = { check: async () => Promise.reject(new Error("连不上")), make: async () => assert.fail("not asked") }
    assert.deepEqual(await downloadWord(checkFails.save, "文档", rows(), 3, broken), { editable: false, reason: "连不上" })

    const makeFails = saver()
    const failing: WordExport = { check: async () => ({ available: true }), make: async () => Promise.reject(new Error("python 退出")) }
    assert.deepEqual(await downloadWord(makeFails.save, "文档", rows(), 3, failing), { editable: false, reason: "可编辑版生成失败：python 退出" })
    assert.equal(makeFails.saved.length, 1, "one file, the pictures, and not the failed one")
  } finally {
    restore()
  }
})
