// The app's two pages and how the URL hash picks between them. No router: the page is
// just `location.hash`, so links, bookmarks and browser back/forward all work.

import { PLANTS } from './plants'
import type { StoredSettings } from './storage'

export type Page = 'setup' | 'plan'

export const PAGES: readonly Page[] = ['setup', 'plan']

/** Visible name of each page, used for the nav link, the page heading and the title. */
export const PAGE_NAMES: Record<Page, string> = {
  setup: 'Setup',
  plan: 'My plan',
}

/** The hash that links to a page, e.g. "#plan". */
export function pageHash(page: Page): string {
  return `#${page}`
}

/**
 * True once the user has made the choices a plan needs: a last spring frost date and at
 * least one plant from the catalog. The safety buffer doesn't count; an invalid buffer is
 * shown as an error on the plan page instead.
 */
export function hasPlanInputs(
  settings: Pick<StoredSettings, 'lastFrost'>,
  selectedPlantIds: readonly string[],
): boolean {
  if (settings.lastFrost === undefined) return false
  return selectedPlantIds.some((id) => PLANTS.some((p) => p.id === id))
}

/**
 * The page for a `location.hash` value. "#setup" and "#plan" pick that page; anything else
 * (empty, "#", unknown) falls back to the plan once the user has one, otherwise setup.
 */
export function pageFromHash(hash: string, ready: boolean): Page {
  for (const page of PAGES) {
    if (hash === pageHash(page)) return page
  }
  return ready ? 'plan' : 'setup'
}

/** The document title for a page, e.g. "My plan – Garden planner". */
export function pageTitle(page: Page): string {
  return `${PAGE_NAMES[page]} – Garden planner`
}
