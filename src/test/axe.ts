import type { AxeResults } from 'axe-core'
import { configureAxe } from 'vitest-axe'

// jsdom has no layout engine and no canvas. Without layout axe cannot measure
// color contrast. Without a canvas, label-content-name-mismatch cannot tell
// icon ligatures from text, so axe 4.14 and newer report it as an error
// ("error-occurred") on the first button it checks. Both need a real browser,
// where they are checked with tools/local_axe instead.
const rulesJsdomCannotCheck = ['color-contrast', 'label-content-name-mismatch']

export const axe = configureAxe({
  rules: Object.fromEntries(rulesJsdomCannotCheck.map((id) => [id, { enabled: false }])),
})

// axe reports some problems, such as aria-label on an element without a role,
// as "incomplete" instead of a violation, so both lists are treated as failures.
// Returns "rule-id: selector" strings so a failing test shows what to fix.
export async function findViolations(container: HTMLElement) {
  const results: AxeResults = await axe(container)

  return [...results.violations, ...results.incomplete]
    .filter((result) => !rulesJsdomCannotCheck.includes(result.id))
    .map(
      (result) =>
        `${result.id}: ${result.nodes.map((node) => node.target.join(' ')).join(', ')}`,
    )
}
