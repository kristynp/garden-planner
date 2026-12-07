// The app's pages and how the URL hash picks between them. No router: the page is
// just `location.hash`, so links, bookmarks and browser back/forward all work.

import { PLANTS } from './plants'
import type { StoredSettings } from './storage'

export type Page = 'setup' | 'plan' | 'notes'

export const PAGES: readonly Page[] = ['setup', 'plan', 'notes']

/** Visible name of each page, used for the nav link, the page heading and the title. */
export const PAGE_NAMES: Record<Page, string> = {
  setup: 'Setup',
  plan: 'My plan',
  notes: 'Notes',
}

/** The hash that links to a page, e.g. "#plan". */
export function pageHash(page: Page): string {
  return `#${page}`
}

/**
 * True once the user has made the choices a plan needs: a last spring frost date and at
 * least one plant from the catalog.
 */
export function hasPlanInputs(
  settings: Pick<StoredSettings, 'lastFrost'>,
  selectedPlantIds: readonly string[],
): boolean {
  if (settings.lastFrost === undefined) return false
  return selectedPlantIds.some((id) => PLANTS.some((p) => p.id === id))
}

/**
 * The page for a `location.hash` value. "#setup", "#plan" and "#notes" pick that page;
 * anything else (empty, "#", unknown) falls back to the plan once the user has one,
 * otherwise setup. Notes is never the default.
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
