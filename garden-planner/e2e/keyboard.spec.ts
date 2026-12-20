// Keyboard smoke tests: Tab reaches the page links and then each page's first control, each
// with a visible focus indicator; a disclosure opens and closes with Enter and ignores Escape.

import type { Page } from '@playwright/test'
import { openApp } from './support/app'
import { SEEDED_STATE } from './support/seed'
import { expect, test } from './support/test'

/** What has focus and whether it shows a focus indicator (an outline or a box shadow). */
async function focusInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement
    if (el === null || el === document.body) return undefined
    const style = getComputedStyle(el)
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
    const shadow = style.boxShadow !== 'none'
    const main = document.querySelector('main')
    // The first element in <main> reachable by Tab (the app uses no positive tabindex).
    const tabbable = main
      ? [...main.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')].find(
          (c) => c.tabIndex >= 0 && !c.matches(':disabled') && c.checkVisibility({ visibilityProperty: true }),
        )
      : undefined
    return {
      label: `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}"`,
      inNav: el.closest('nav[aria-label="Pages"]') !== null,
      inMain: main?.contains(el) ?? false,
      isFirstInMain: el === tabbable,
      visibleIndicator: outline || shadow,
    }
  })
}

/** Presses Tab until `done` holds for the focused element, at most `max` times. */
async function tabUntil(
  page: Page,
  done: (info: NonNullable<Awaited<ReturnType<typeof focusInfo>>>) => boolean,
  max = 30,
) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const info = await focusInfo(page)
    if (info !== undefined && done(info)) return info
  }
  throw new Error(`Tab never reached the element after ${max} presses`)
}

for (const hash of ['#setup', '#plan', '#notes', '#plant-health', '#hydroponics']) {
  test(`Tab reaches the page links and the first control on ${hash}`, async ({ page }) => {
    await openApp(page, { state: SEEDED_STATE, hash, width: 1280 })

    const nav = await tabUntil(page, (info) => info.inNav)
    expect(nav.visibleIndicator, `focus indicator on ${nav.label}`).toBe(true)

    const first = await tabUntil(page, (info) => info.inMain)
    expect(first.isFirstInMain, `${first.label} is the first control in main`).toBe(true)
    expect(first.visibleIndicator, `focus indicator on ${first.label}`).toBe(true)
  })
}

test('a task tips disclosure opens and closes with Enter and ignores Escape', async ({ page }) => {
  await openApp(page, { state: SEEDED_STATE, hash: '#plan', width: 1280 })
  const toggle = page.locator('button.task-tips-toggle').first()
  await toggle.focus()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')

  await page.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(toggle).toBeFocused()

  // The disclosure pattern gives Escape no job: it must not close, move focus or navigate.
  await page.keyboard.press('Escape')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(toggle).toBeFocused()
  await expect(page).toHaveURL(/#plan$/)

  await page.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(toggle).toBeFocused()
})
