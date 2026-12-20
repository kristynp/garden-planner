// The `test` every spec imports: Playwright's, plus an automatic check that the page logged
// no console errors and threw no uncaught errors during the test.

import { expect, test as base } from '@playwright/test'

export { expect }

export const test = base.extend<{ noPageErrors: void }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`)
      })
      page.on('pageerror', (error) => errors.push(`page error: ${error.message}`))
      await use()
      expect(errors, 'no console or page errors').toEqual([])
    },
    { auto: true },
  ],
})
