import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')

describe('focus is not hidden by floating layers', () => {
  it('keeps keyboard focus clear of the fixed status toast', () => {
    const app = read('./App.css')
    const tokens = read('./styles/tokens.css')
    const index = read('./index.css')

    // The toast is the only fixed layer other than the dialog overlay, and it sits at the bottom.
    expect(app).toMatch(/\.status-region\s*\{[^}]*position:\s*fixed[^}]*\}/)
    expect(app.match(/position:\s*fixed/g)).toHaveLength(2)
    const bottom = Number(app.match(/\.status-region\s*\{[^}]*bottom:\s*(\d+)px/)?.[1])
    const clearance = Number(tokens.match(/--toast-clearance:\s*(\d+)px/)?.[1])

    // Room for a toast of three lines on a phone (3 x 26px of text plus 24px of padding) above its offset.
    expect(clearance).toBeGreaterThanOrEqual(bottom + 3 * 26 + 24)
    expect(index).toMatch(/html\s*\{[^}]*scroll-padding-block:\s*16px var\(--toast-clearance\)/)
  })

  it('has no sticky or fixed header that needs top padding', () => {
    expect(read('./App.css')).not.toMatch(/position:\s*sticky/)
    expect(read('./index.css')).not.toMatch(/position:\s*sticky/)
  })
})
