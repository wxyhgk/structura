import { expect, test, type Page } from "@playwright/test"
import { canvasCentre } from "./support.ts"

// The page of a ```structura block in an article of RetainNote (block.html), with a stand-in
// for RetainNote's retainnote.block that records what the page writes back.

type Written = { sets: string[]; pictures: string[] }

/** Opens block.html with a block whose get() answers with `state`, or fails when it is null. */
async function openBlock(page: Page, state: string | null) {
  await page.addInitScript((given) => {
    const written: Written = { sets: [], pictures: [] }
    Object.assign(window, {
      written,
      retainnote: {
        block: {
          get: () => (given == null ? Promise.reject(new Error("offline")) : Promise.resolve({ state: given, meta: "" })),
          set: (next: string) => (written.sets.push(next), Promise.resolve(true)),
          picture: (data: string) => (written.pictures.push(data), Promise.resolve("url")),
        },
      },
    })
  }, state)
  await page.goto("/block.html")
}

const written = (page: Page) => page.evaluate(() => (window as unknown as { written: Written }).written)

test("a block that could not be read is not opened, and nothing is written over it", async ({ page }) => {
  await openBlock(page, null)
  await expect(page.getByRole("alert")).toContainText("没能读取这个块")
  await expect(page.getByTestId("canvas")).toHaveCount(0)
  expect((await written(page)).sets).toEqual([])
})

test("a block that is not a Structura document is not opened either", async ({ page }) => {
  await openBlock(page, "a note, not a drawing")
  await expect(page.getByRole("alert")).toContainText("不是 Structura 文档")
  expect((await written(page)).sets).toEqual([])
})

test("the last change goes out when the page is hidden, before the drawing has been still", async ({ page }) => {
  await page.clock.install()
  await openBlock(page, "")
  await page.getByRole("button", { name: "环 (R)" }).click()
  const centre = await canvasCentre(page)
  await page.mouse.click(centre.x, centre.y)
  await expect(page.getByTestId("formula")).toHaveText("C₆H₆")
  expect((await written(page)).sets).toEqual([])
  // RetainNote closing the block: the page is hidden well before the 400 ms are up.
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")))
  await expect.poll(async () => (await written(page)).sets.length).toBe(1)
  const sent = await written(page)
  expect(JSON.parse(sent.sets[0]).drawing.molecule.atoms).toHaveLength(6)
  expect(sent.pictures[0]).toContain("<svg")
})
