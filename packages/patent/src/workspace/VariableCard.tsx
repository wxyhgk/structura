import { useState } from "react"
import { alternativesOf, sharers, shareSources, type SiteKind, type Variable } from "@structura/markush"
import type { Molecule } from "@structura/core/types"
import type { Run } from "../../../drawing/editor/src/door.ts"
import type { GuideTopic } from "../../../drawing/editor/src/doorUi.ts"
import { SaveTemplateForm } from "../templates/SaveTemplateForm.tsx"
import { TemplatePicker } from "../templates/TemplatePicker.tsx"
import type { Templates } from "../../../drawing/editor/src/door.ts"
import { ClassForm } from "../ClassForm.tsx"
import { describeAlternative } from "@structura/markush/wording"
import { variableEdits } from "../variableEdits.ts"
import { AddBar } from "./AddBar.tsx"
import { AlternativeChips } from "./AlternativeChips.tsx"

/** The inline sketch pad's target: a variable, and a new alternative or the drawn one at an index. */
export type SketchTarget = { name: string; index: number | "new" }

const SITE_LABELS: Record<SiteKind, { label: string; title: string }> = {
  end: { label: "末端", title: "接在一个原子上的取代基" },
  link: { label: "连接基", title: "夹在两个原子之间，两端各接一个" },
  ring: { label: "环内", title: "占住环里的一个位置，与环成两根键" },
}

/** One variable on the board: its alternatives as chips, and every way to add, share or change them. */
export function VariableCard({
  name,
  variables,
  onDrawing,
  nested,
  linker,
  site,
  mol,
  selected,
  colorHetero,
  run,
  onHelp,
  sketch,
  onSketch,
  templates,
  onLibrary,
}: {
  name: string
  variables: Record<string, Variable> | undefined
  onDrawing: boolean
  /** A placeholder inside one of the variables' pieces (R5 in Ar = N–R5). */
  nested: boolean
  /** It sits between two atoms (like L), so it offers a bond and divalent rings. */
  linker: boolean
  site: SiteKind
  mol: Molecule
  selected: number[]
  colorHetero: boolean
  run: Run
  onHelp: (topic: GuideTopic) => void
  /** The alternative open in the inline sketch pad, if this card has it. */
  sketch: number | "new" | null
  onSketch: (index: number | "new" | null) => void
  templates: Templates
  /** Opens the template library for this variable. */
  onLibrary: () => void
}) {
  const variable = variables?.[name]
  /** The variable whose list this one shares, if it shares one; its own list is then read-only. */
  const shared = variable && "sameAs" in variable ? variable.sameAs : null
  const sharedBy = sharers(variables, name)
  const sources = shareSources(variables, name)
  const alternatives = alternativesOf(variables, name)
  const edits = variableEdits(name, variables, run)
  /** The class form: adding a new class, or editing the one at this index. */
  const [classForm, setClassForm] = useState<"new" | number | null>(null)
  /** The alternative being saved as a template, by index. */
  const [templateForm, setTemplateForm] = useState<number | null>(null)
  const keeping = templateForm != null ? alternatives[templateForm] : undefined
  const siteLabel = SITE_LABELS[site]

  return (
    <section className={`rounded-md border bg-(--c-ffffff) ${sketch != null ? "border-(--c-9fc3ee) shadow-sm" : "border-(--c-d0d0d0)"}`} data-testid={`variable-${name}`}>
      <div className="flex items-center gap-2 border-b border-(--c-eeeeee) px-4 py-2.5">
        <span className="font-[Arial,Helvetica,sans-serif] text-[20px] leading-none font-semibold text-(--c-222222)">{name}</span>
        <span className="rounded-sm border border-(--c-d6e4f7) bg-(--c-f1f6fd) px-1.5 py-px text-[11px] text-(--c-1a73e8)" title={siteLabel.title}>
          {siteLabel.label}
        </span>
        {!variable && <span className="rounded-sm bg-(--c-fff4e0) px-1.5 py-px text-[11px] text-(--c-b26a00)">未定义</span>}
        {!onDrawing && <span className="rounded-sm bg-(--c-f0f0f0) px-1.5 py-px text-[11px] text-(--c-777777)">{nested ? "在片段里" : "图上没有"}</span>}
        {variable && !shared && <span className="text-[11px] text-(--c-888888)">{alternatives.length} 个候选项</span>}
        <div className="ml-auto flex items-center gap-3">
          {sharedBy.length > 0 ? (
            <span className="text-(--c-666666)">{sharedBy.join("、")} 与它相同</span>
          ) : (
            (shared || sources.length > 0) && (
              <select
                className="h-7 rounded-sm border border-(--c-d0d0d0) bg-(--c-ffffff) px-1 outline-none focus:border-(--c-1a73e8)"
                value={shared ?? ""}
                onChange={(event) => edits.share(event.target.value)}
                aria-label={`${name} 的候选项来源`}
              >
                <option value="">自己填写候选项</option>
                {sources.map((source) => (
                  <option key={source} value={source}>
                    与 {source} 相同
                  </option>
                ))}
              </select>
            )
          )}
          {variable && !shared && sharedBy.length === 0 && (
            <button className="text-[12px] text-(--c-888888) hover:text-(--c-d1242f)" onClick={() => edits.save([])} aria-label={`删除 ${name}`}>
              清空
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5 px-4 py-3">
        <AlternativeChips
          alternatives={alternatives}
          readOnly={shared != null}
          colorHetero={colorHetero}
          editing={classForm ?? sketch}
          onEditClass={(index) => {
            onSketch(null)
            setTemplateForm(null)
            setClassForm(index)
          }}
          onEditFragment={(index) => {
            setClassForm(null)
            onSketch(index)
          }}
          onRemove={(index) => {
            setTemplateForm(null)
            edits.remove(index)
          }}
          onSaveTemplate={(index) => {
            setClassForm(null)
            setTemplateForm(index)
          }}
        />

        {keeping ? (
          <SaveTemplateForm
            key={templateForm}
            templates={templates}
            site={site}
            alternative={keeping}
            initial={{ name: keeping.kind === "fragment" ? keeping.name : describeAlternative(keeping) }}
            onDone={() => setTemplateForm(null)}
            onCancel={() => setTemplateForm(null)}
          />
        ) : shared ? (
          <p className="text-(--c-888888)">要修改，请到 {shared} 里改。</p>
        ) : classForm != null ? (
          <ClassForm
            key={String(classForm)}
            initial={typeof classForm === "number" ? alternatives[classForm] : undefined}
            onSave={(item) => {
              if (typeof classForm === "number") edits.replace(classForm, item)
              else edits.add(item)
              setClassForm(null)
            }}
            onCancel={() => setClassForm(null)}
          />
        ) : (
          <AddBar
            name={name}
            linker={linker}
            empty={alternatives.length === 0}
            canCapture={selected.length > 0}
            edits={edits}
            picker={<TemplatePicker templates={templates} site={site} alternatives={alternatives} colorHetero={colorHetero} onAdd={(item) => edits.add(item)} onLibrary={onLibrary} />}
            onCapture={() => edits.capture(mol, selected)}
            onClass={() => setClassForm("new")}
            onSketch={() => onSketch("new")}
            onHelp={onHelp}
          />
        )}
      </div>
    </section>
  )
}
