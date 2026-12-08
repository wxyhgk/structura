import { expect, test, type Page } from "@playwright/test"
import { fileURLToPath } from "node:url"
import { openFile, openMarkush } from "./support.ts"

// The 通式 page is the editor's own frame with its workspace beside the canvas, and shares what
// the editor holds in the page: its theme (the workspace's panes, results and structures are
// light as they were, and dark with 查看 → 深色, remembered) and its one RDKit (set up by the site).

const fixture = (name: string) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url))

/** Lightness of a computed rgb() colour, 0 to 1. */
const lightness = (rgb: string) => {
  const [r, g, b] = rgb.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((value) => Number(value) / 255)
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2
}

const look = (page: Page) =>
  page.evaluate(() => {
    const workspace = document.querySelector("[data-testid=markush-workspace]")!
    const card = workspace.querySelector("[data-testid=enumerated-compound]")!
    // Each structure is a picture, an SVG in a data URL: its ground and its ink are what it was painted with.
    const svg = decodeURIComponent((card.querySelector("img") as HTMLImageElement).src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""))
    return {
      dark: document.querySelector(".chem-app")!.classList.contains("chem-dark"),
      workspace: getComputedStyle(workspace).backgroundColor,
      card: getComputedStyle(card).backgroundColor,
      ground: /<rect[^>]* fill="(#[0-9a-f]{6})"/.exec(svg)?.[1] ?? null,
      ink: /<line[^>]* stroke="(#[0-9a-f]{6})"/.exec(svg)?.[1] ?? null,
    }
  })

test("on the 通式 page, light is as it was; 查看 → 深色 turns the workspace, its results and their structures dark, remembered", async ({ page }) => {
  await openMarkush(page)
  await openFile(page, fixture("benzene-R1-anywhere.structura"))
  await expect(page.getByTestId("results-summary")).toContainText("得到 2 个不同的化合物")
  const light = await look(page)
  expect(light.dark).toBe(false)
  expect(lightness(light.workspace)).toBeGreaterThan(0.85)
  expect(light).toMatchObject({ ground: "#ffffff", ink: "#222222" })

  await page.getByRole("button", { name: "查看", exact: true }).click()
  await page.getByRole("menuitemradio", { name: "深色" }).click()
  const dark = await look(page)
  expect(dark.dark).toBe(true)
  expect(lightness(dark.workspace)).toBeLessThan(0.25)
  expect(lightness(dark.card)).toBeLessThan(0.3)
  const hexLightness = (color: string | null) => lightness(`rgb(${[1, 3, 5].map((at) => parseInt(color!.slice(at, at + 2), 16)).join(",")})`)
  expect(hexLightness(dark.ground)).toBeLessThan(0.2)
  expect(hexLightness(dark.ink)).toBeGreaterThan(0.8)

  await page.reload()
  await expect(page.locator(".chem-app")).toHaveClass(/chem-dark/)
  await expect(page.getByTestId("markush-workspace")).toBeVisible()
})

const RDKIT_WASM = fileURLToPath(new URL("../node_modules/@rdkit/rdkit/dist/RDKit_minimal.wasm", import.meta.url))

test("the 通式 page and the editor around it share one RDKit: the site's configureRDKit applies to the page, and the wasm is fetched once", async ({ page }) => {
  const fetched: string[] = []
  await page.route("**/*.wasm", (route) => {
    fetched.push(route.request().url())
    return route.fulfill({ path: RDKIT_WASM, contentType: "application/wasm" })
  })
  await openMarkush(page)
  await openFile(page, fixture("benzene-R1-anywhere.structura"))
  await expect(page.getByTestId("results-summary")).toContainText("得到 2 个不同的化合物")
  // The results' properties are the page's RDKit; the editor's own SMILES reading is the same loader.
  await page.getByTestId("view-table").click()
  await expect(page.locator('[data-column="prop:logp"]').first()).toHaveText(/^-?\d+\.\d\d$/)
  expect(fetched).toHaveLength(1)
  expect(new URL(fetched[0]).pathname).toMatch(/^\/assets\/RDKit_minimal-[\w-]+\.wasm$/)
  expect(new URL(fetched[0]).hostname).toBe("localhost")
})
