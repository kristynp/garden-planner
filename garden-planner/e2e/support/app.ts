// Opening the app in a known state: a fixed date, a viewport width, and saved data put in
// localStorage before any app code runs.

import type { Page } from '@playwright/test'
import type { AppState } from '../../src/lib/storage'
import { TODAY } from './seed'

/** The app's localStorage key (src/lib/storage's STORAGE_KEY). */
export const STORAGE_KEY = 'garden-planner:v1'

export const VIEWPORT_HEIGHT = 800

export type OpenOptions = {
  /** Saved data to start from; undefined for a fresh, empty browser. */
  state: AppState | undefined
  /** The page's hash, e.g. "#plan". */
  hash: string
  width: number
}

export async function openApp(page: Page, { state, hash, width }: OpenOptions): Promise<void> {
  // A fixed instant, noon in Denver (the browser's time zone, set in playwright.config.ts),
  // so the page's "today" is TODAY whatever time zone the test computer itself is in. It
  // keeps the schedule, the week and month shown, and the screenshots the same on every
  // run. Timers still run.
  await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00-06:00`))
  await page.setViewportSize({ width, height: VIEWPORT_HEIGHT })
  if (state !== undefined) {
    await page.addInitScript(
      ({ key, value }) => window.localStorage.setItem(key, value),
      { key: STORAGE_KEY, value: JSON.stringify(state) },
    )
  }
  await page.goto(hash)
  await page.locator('h2.page-heading').waitFor()
  await settle(page)
}

/**
 * Waits until fonts and images are loaded, so text and layout are final before anything is
 * measured or screenshotted. Lazy-loaded photos below the fold are switched to eager
 * loading first: otherwise they'd load mid-check (or never), and full-page screenshots
 * would show them blank. Call it again after opening content that has photos.
 */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    const images = [...document.images]
    for (const img of images) if (img.loading === 'lazy') img.loading = 'eager'
    await Promise.all(
      images.map((img) =>
        img.complete
          ? undefined
          : new Promise((resolve) => {
              img.addEventListener('load', resolve, { once: true })
              img.addEventListener('error', resolve, { once: true })
            }),
      ),
    )
  })
}
