// With reduced motion asked for, nothing moves for longer than 0.01s: the plan in each
// view, and Setup and Notes, which have the most disclosures and forms.

import { openApp } from './support/app'
import { longMotion } from './support/layoutChecks'
import { SEEDED_STATE } from './support/seed'
import { expect, test } from './support/test'

const PAGES = [
  { name: 'list plan', hash: '#plan', view: 'list' },
  { name: 'week plan', hash: '#plan', view: 'week' },
  { name: 'month plan', hash: '#plan', view: 'month' },
  { name: 'Setup page', hash: '#setup', view: 'list' },
  { name: 'Notes page', hash: '#notes', view: 'list' },
] as const

for (const { name, hash, view } of PAGES) {
  test(`no transition or animation over 0.01s on the ${name} with reduced motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openApp(page, { state: { ...SEEDED_STATE, view }, hash, width: 1280 })
    expect(await longMotion(page, 0.01)).toEqual([])
  })
}
