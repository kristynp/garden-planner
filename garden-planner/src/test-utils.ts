// Shared helpers for component tests (jsdom). Not part of the app bundle.
import { fireEvent, screen, within } from '@testing-library/react'
import axe from 'axe-core'
import indexHtml from '../index.html?raw'
import { PLANTS } from './lib/plants'
import { computeGardenSchedule, type ScheduleEvent } from './lib/schedule'
import type { StorageLike } from './lib/storage'

/** In-memory stand-in for localStorage. */
export class MemoryStorage implements StorageLike {
  private data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
}

export function setDate(label: RegExp, value: string) {
  // Date inputs in jsdom don't accept typed keystrokes, so set the value directly.
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

/**
 * The test document is jsdom's blank page; copy lang and title from the real index.html
 * so axe checks what the browser actually gets.
 */
export function copyIndexHtmlLangAndTitle() {
  const page = new DOMParser().parseFromString(indexHtml, 'text/html')
  document.documentElement.lang = page.documentElement.lang
  document.title = page.title
}

/** Runs axe on the whole document and returns readable violation summaries. */
export async function axeViolations(): Promise<string[]> {
  const results = await axe.run(document.documentElement, {
    // jsdom has no layout or rendering, so axe can't compute contrast there.
    // Contrast is checked by hand; see the ratios in index.css.
    rules: { 'color-contrast': { enabled: false } },
  })
  return results.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
  )
}

/** Clears the URL hash without firing hashchange, so each test starts on the default page. */
export function resetHash() {
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

type Clicker = { click: (element: Element) => Promise<void> }

/**
 * Clicks a page link in the "Pages" nav and waits for that page's heading. jsdom fires
 * hashchange asynchronously, like a browser.
 */
export async function goToPage(user: Clicker, name: 'Setup' | 'My plan') {
  const nav = screen.getByRole('navigation', { name: 'Pages' })
  await user.click(within(nav).getByRole('link', { name }))
  await screen.findByRole('heading', { level: 2, name })
}

/** Schedule events for some catalog plants from a last frost date, with the default 14-day buffer. */
export function scheduleEvents(plantIds: readonly string[], lastFrost: string): ScheduleEvent[] {
  const plants = PLANTS.filter((p) => plantIds.includes(p.id))
  return computeGardenSchedule(plants, { lastFrost, safetyBufferDays: 14 }).events
}
