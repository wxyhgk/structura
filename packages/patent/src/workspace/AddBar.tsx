import { useState, type ReactNode } from "react"
import { HelpLink, type GuideTopic } from "../../../drawing/editor/src/doorUi.ts"
import type { variableEdits } from "../variableEdits.ts"
import { composing } from "../../../drawing/editor/src/door.ts"

const ACTION =
  "rounded-sm border border-(--c-9fc3ee) bg-(--c-ffffff) px-2.5 py-1 text-(--c-1a73e8) hover:bg-(--c-e8f1fb) disabled:border-(--c-dddddd) disabled:text-(--c-aaaaaa) disabled:hover:bg-transparent"

/**
 * The ways to add to a variable's list: typing elements and abbreviations, one-click templates,
 * the full class form, drawing a piece, or taking the piece selected on the canvas.
 */
export function AddBar({
  name,
  linker,
  empty,
  canCapture,
  edits,
  picker,
  onCapture,
  onClass,
  onSketch,
  onHelp,
}: {
  name: string
  linker: boolean
  /** The list is empty, so the field says what to type. */
  empty: boolean
  /** Atoms are selected on the canvas. */
  canCapture: boolean
  edits: ReturnType<typeof variableEdits>
  /** The templates offered for this variable. */
  picker: ReactNode
  /** Takes the selection in; returns why it could not, if it could not. */
  onCapture: () => string | null
  onClass: () => void
  onSketch: () => void
  onHelp: (topic: GuideTopic) => void
}) {
  const [text, setText] = useState("")
  const [unknown, setUnknown] = useState<string[]>([])
  /** Why the selection could not be taken in as a piece, until the next try. */
  const [captureProblem, setCaptureProblem] = useState<string | null>(null)

  /** Adds what was typed; words that are no element or abbreviation stay in the field, flagged. */
  function addLabels() {
    const rejected = edits.addText(text)
    setUnknown(rejected)
    setText(rejected.join(", "))
  }

  return (
    <div className="space-y-2">
      <input
        className="h-8 w-full rounded-sm border border-(--c-d0d0d0) bg-(--c-ffffff) px-2.5 text-[13px] outline-none focus:border-(--c-1a73e8)"
        placeholder={linker ? "输入候选项：单键, O, (CH2)1-3…，回车添加" : empty ? "输入候选项：H, Cl, CN, Me, Ph；环里 N, CR3…，回车添加" : "继续输入，回车添加"}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setUnknown([])
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !composing(event)) addLabels()
        }}
        aria-label={`${name} 的候选项`}
      />
      {unknown.length > 0 && (
        <p className="text-(--c-b26a00)">看不懂：{unknown.join("、")}。只能填元素或缩写（如 H、Cl、CN、Me、Ph）；烷基、芳基这类范围请用类别。</p>
      )}
      {picker}
      <div className="flex flex-wrap items-center gap-1.5">
        <button className={ACTION} onClick={onClass} title="选类别，填碳数范围和取代情况">
          + 类别…
        </button>
        <button className={`${ACTION} font-medium`} onClick={onSketch} title="在卡片里展开画板，画出这个基团，再加进候选项">
          ✎ 画一个
        </button>
        <button
          className={ACTION}
          disabled={!canCapture}
          onClick={() => setCaptureProblem(onCapture())}
          title="在画布上单独画出片段，用 * 标出接到通式上的位置（双击原子输入 *；连接基画两个 *），选中整个片段后点这里"
        >
          + 用选中的结构
        </button>
        <span className="ml-1 flex items-center">
          <HelpLink onClick={() => onHelp("fragments")} label="片段怎么画" />
        </span>
      </div>
      {captureProblem && <p className="text-(--c-b26a00)">{captureProblem}</p>}
    </div>
  )
}
