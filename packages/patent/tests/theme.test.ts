import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { TOKENS, tokensCss, usedColours } from "../scripts/theme-tokens.ts"

// The 通式 page's colours turn over in the dark theme as the editor's do: each --c-<hex> it
// names has a token of its own, with its light and dark value, in src/styles/tokens.css, which
// the page loads itself (its colours are not the published editor's to carry).

test("styles/tokens.css is up to date with the colours the 通式 page uses (npm run tokens -w @structura/markush-page)", () => {
  assert.ok(usedColours().length > 10, "the scan sees the page's colours")
  assert.equal(readFileSync(TOKENS, "utf8"), tokensCss())
})
