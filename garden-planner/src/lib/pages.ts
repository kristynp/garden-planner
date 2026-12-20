// The app's pages and how the URL hash picks between them. No router: the page is
// just `location.hash`, so links, bookmarks and browser back/forward all work.

import { BUILT_IN_CATALOG, type PlantCatalog } from './catalog'
import { chosenPerennials } from './perennials'
import { gardenPlants, type PlantSelection } from './plantSelection'
import type { StoredSettings } from './storage'

export type Page = 'setup' | 'plan' | 'notes' | 'plant-health' | 'hydroponics'

export const PAGES: readonly Page[] = ['setup', 'plan', 'notes', 'plant-health', 'hydroponics']

/** Visible name of each page, used for the nav link, the page heading and the title. */
export const PAGE_NAMES: Record<Page, string> = {
  setup: 'Setup',
  plan: 'My plan',
  notes: 'Notes',
  'plant-health': 'Plant health',
  hydroponics: 'Hydroponics',
}

/** The hash that links to a page, e.g. "#plan". */
export function pageHash(page: Page): string {
  return `#${page}`
}

/** The two views of the Plant health page. Garden is the default. */
export type PlantHealthView = 'garden' | 'hydroponics'

export const PLANT_HEALTH_VIEWS: readonly PlantHealthView[] = ['garden', 'hydroponics']

/** Visible name of each view, used for its switch button and (Hydroponics) the title. */
export const PLANT_HEALTH_VIEW_NAMES: Record<PlantHealthView, string> = {
  garden: 'Garden',
  hydroponics: 'Hydroponics',
}

/** The hash for a Plant health view: "#plant-health" (Garden) or "#plant-health/hydroponics". */
export function plantHealthHash(view: PlantHealthView): string {
  return view === 'garden' ? pageHash('plant-health') : `${pageHash('plant-health')}/${view}`
}

/** The Plant health page's sub-paths start with this, e.g. "#plant-health/hydroponics". */
const PLANT_HEALTH_SUB_PATH = `${pageHash('plant-health')}/`

/**
 * The Plant health view for a `location.hash` value: Hydroponics for exactly
 * "#plant-health/hydroponics", otherwise Garden (including unknown sub-paths such as
 * "#plant-health/pests", and hashes for other pages).
 */
export function plantHealthViewFromHash(hash: string): PlantHealthView {
  return hash === plantHealthHash('hydroponics') ? 'hydroponics' : 'garden'
}

/**
 * True once the user has made the choices a plan needs: a last spring frost date and at
 * least one plant from the catalog, in spring or fall (a fall crop alone counts), or at
 * least one perennial.
 */
export function hasPlanInputs(
  settings: Pick<StoredSettings, 'lastFrost'>,
  selection: PlantSelection & { perennialIds?: readonly string[] },
  catalog: PlantCatalog = BUILT_IN_CATALOG,
): boolean {
  if (settings.lastFrost === undefined) return false
  return (
    gardenPlants(selection, catalog).length > 0 ||
    chosenPerennials(selection.perennialIds ?? []).length > 0
  )
}

/**
 * The page for a `location.hash` value. "#setup", "#plan", "#notes", "#plant-health" and
 * "#hydroponics" pick that page, and so does any "#plant-health/…" sub-path (see
 * plantHealthViewFromHash for the view). Anything else (empty, "#", unknown) falls back to
 * the plan once the user has one, otherwise setup. Notes, Plant health and Hydroponics are
 * never the default.
 */
export function pageFromHash(hash: string, ready: boolean): Page {
  for (const page of PAGES) {
    if (hash === pageHash(page)) return page
  }
  if (hash.startsWith(PLANT_HEALTH_SUB_PATH)) return 'plant-health'
  return ready ? 'plan' : 'setup'
}

/**
 * The document title for a page, e.g. "My plan – Garden planner". Plant health's
 * Hydroponics view names the view too ("Plant health: Hydroponics – Garden planner"); its
 * default Garden view doesn't.
 */
export function pageTitle(page: Page, view: PlantHealthView = 'garden'): string {
  const name =
    page === 'plant-health' && view !== 'garden'
      ? `${PAGE_NAMES[page]}: ${PLANT_HEALTH_VIEW_NAMES[view]}`
      : PAGE_NAMES[page]
  return `${name} – Garden planner`
}
