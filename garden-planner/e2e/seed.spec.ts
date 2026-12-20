// The seeded data must be data the app accepts as is: if a later change made the app drop
// or rewrite part of it on load, the page checks would quietly test less.

import { openApp, STORAGE_KEY } from './support/app'
import { SEEDED_STATE } from './support/seed'
import { expect, test } from './support/test'

test('the app keeps every part of the seeded data', async ({ page }) => {
  // An unknown field the app drops on load and is gone after its first save. Waiting for it
  // to go proves the stored data below is the app's own save, not just the seed read back.
  const withProbe = { ...SEEDED_STATE, _probe: true }
  await openApp(page, { state: withProbe, hash: '#plan', width: 1280 })
  const stored = () => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
  await expect.poll(async () => JSON.parse((await stored()) ?? '{}')).not.toHaveProperty('_probe')
  expect(JSON.parse((await stored()) ?? 'null')).toEqual(SEEDED_STATE)
})
