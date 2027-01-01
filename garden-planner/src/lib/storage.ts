// The only module that touches localStorage. Everything else reads and writes app state
// through loadState/saveState, so the backing store can be swapped out later.

import { buildCatalog } from './catalog'
import { sanitizeCustomPerennials } from './customPerennials'
import { sanitizeCustomPlants } from './customPlants'
import { isValidIsoDate, type IsoDate } from './dates'
import { defaultFertilizeSettings, isValidFertilizeWeeks, type FertilizeSettings } from './fertilize'
import { sanitizeFrostCache, type FrostLookupCache } from './frostLookup'
import { defaultHydroponics, sanitizeHydroponics, type HydroponicsState } from './hydroponics'
import { movePlantNotes, pruneNotes, sanitizeNotes, type Notes } from './notes'
import type { Perennial } from './perennials'
import { hasFallCrop, type Plant } from './plants'
import { isTaskKey } from './tasks'

export const STORAGE_KEY = 'garden-planner:v1'

/** Like schedule's Settings, but the frost dates may not be entered yet. */
export type StoredSettings = {
  lastFrost?: IsoDate
  firstFrost?: IsoDate
}

/** How the plant schedule is shown. */
export type ViewMode = 'list' | 'week' | 'month'

export type AppState = {
  settings: StoredSettings
  /**
   * Plants whose main planting the user chose, without duplicates: the Spring checkbox, or
   * for fall-only plants such as garlic the Fall checkbox (see lib/plantSelection). Each
   * gets its own steps. The name predates the Spring/Fall columns and is kept so old saves
   * load unchanged.
   */
  selectedPlantIds: string[]
  /**
   * Plants the user wants a fall crop of (the Fall checkbox of a plant with a fall crop),
   * without duplicates. Independent of selectedPlantIds: a plant only here is grown in fall
   * only. Older saves could keep an opt-in for an unselected plant (it was then ignored);
   * those now load as fall-only plantings. Optional in older saves.
   */
  fallCropPlantIds: string[]
  /**
   * Perennials in the user's garden (see lib/perennials), without duplicates; each gets its
   * yearly care tasks. Optional in older saves.
   */
  perennialIds: string[]
  /** Optional in stored data (older saves don't have it); always set once loaded. */
  view: ViewMode
  /** Keys (see taskKey) of tasks marked done, without duplicates. Optional in older saves. */
  done: string[]
  /** Whether done tasks are shown (marked) instead of hidden. Optional in older saves. */
  showCompleted: boolean
  /** Year-to-year notes (see lib/notes). Optional in older saves. */
  notes: Notes
  /** Fertilizing reminders (see lib/fertilize). Optional in older saves, which get the defaults. */
  fertilize: FertilizeSettings
  /**
   * The hydroponic units' slots, plant list and general notes (see lib/hydroponics).
   * Optional in older saves, which get empty units, no plants and no notes.
   */
  hydroponics: HydroponicsState
  /**
   * The user's own plants (see lib/customPlants), used in the garden like built-in ones.
   * Optional in older saves.
   */
  customPlants: Plant[]
  /**
   * The user's own perennials (see lib/customPerennials), used in the garden like built-in
   * ones. Optional in older saves.
   */
  customPerennials: Perennial[]
}

/** The subset of the Web Storage API this module needs. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function defaultState(): AppState {
  return {
    settings: {},
    selectedPlantIds: [],
    fallCropPlantIds: [],
    perennialIds: [],
    view: 'list',
    done: [],
    showCompleted: false,
    notes: {},
    fertilize: defaultFertilizeSettings(),
    hydroponics: defaultHydroponics(),
    customPlants: [],
    customPerennials: [],
  }
}

/** The browser's localStorage, or undefined if it is missing or blocked. */
function browserStorage(): StorageLike | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    // Some browsers throw on access when storage is disabled.
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isViewMode(value: unknown): value is ViewMode {
  return value === 'list' || value === 'week' || value === 'month'
}

/** The stored view, migrating 'calendar' (the month grid's old name) to 'month'. */
function storedViewMode(value: unknown): ViewMode | undefined {
  if (value === 'calendar') return 'month'
  return isViewMode(value) ? value : undefined
}

/** The strings in `value` that are in `allowed`, without duplicates; [] if not an array. */
function knownIds(value: unknown, allowed: ReadonlySet<string>): string[] {
  if (!Array.isArray(value)) return []
  const ids = value.filter((id): id is string => typeof id === 'string' && allowed.has(id))
  return [...new Set(ids)]
}

/**
 * Built-in plants that moved to the perennials: old plant id to new perennial id. A save
 * that chose the plant gets the perennial instead, and the plant's notes move with it.
 * Its planting steps' done marks have no matching care task, so they're left as they are
 * (unused, like any other done mark for a plant no longer in the garden).
 */
const PLANTS_NOW_PERENNIALS: ReadonlyMap<string, string> = new Map([
  ['jerusalem-artichoke', 'perennial-jerusalem-artichoke'],
])

/** Whether `id` is one of the strings in `value` (a stored list of ids). */
function storedListHas(value: unknown, id: string): boolean {
  return Array.isArray(value) && value.includes(id)
}

/**
 * App state from stored (or backed-up) data. Validates each field separately, so one bad
 * value doesn't discard the rest.
 */
export function sanitizeState(raw: unknown): AppState {
  const state = defaultState()
  if (!isRecord(raw)) return state

  // Only known fields are copied, so ones the app no longer uses (such as the old
  // safetyBufferDays) are dropped on load and gone after the next save.
  const settings = raw.settings
  if (isRecord(settings)) {
    if (isValidIsoDate(settings.lastFrost)) state.settings.lastFrost = settings.lastFrost
    if (isValidIsoDate(settings.firstFrost)) state.settings.firstFrost = settings.firstFrost
  }

  // The user's own plants and perennials come first: the ones chosen are checked against
  // them too.
  state.customPlants = sanitizeCustomPlants(raw.customPlants)
  state.customPerennials = sanitizeCustomPerennials(raw.customPerennials)
  const catalog = buildCatalog(state.customPlants, state.customPerennials)
  state.selectedPlantIds = knownIds(raw.selectedPlantIds, new Set(catalog.byId.keys()))
  // Unknown plants and plants without fall-crop data are dropped.
  state.fallCropPlantIds = knownIds(
    raw.fallCropPlantIds,
    new Set(catalog.plants.filter(hasFallCrop).map((p) => p.id)),
  )
  // Unknown perennials (say, from a newer version) are dropped.
  state.perennialIds = knownIds(raw.perennialIds, new Set(catalog.perennialsById.keys()))
  for (const [plantId, perennialId] of PLANTS_NOW_PERENNIALS) {
    const chosen =
      storedListHas(raw.selectedPlantIds, plantId) || storedListHas(raw.fallCropPlantIds, plantId)
    if (chosen && !state.perennialIds.includes(perennialId)) state.perennialIds.push(perennialId)
  }

  state.view = storedViewMode(raw.view) ?? state.view

  if (Array.isArray(raw.done)) state.done = [...new Set(raw.done.filter(isTaskKey))]
  if (typeof raw.showCompleted === 'boolean') state.showCompleted = raw.showCompleted
  state.notes = sanitizeNotes(raw.notes)
  // On purpose even when the plant was never picked: its notes then show under the
  // perennial's name, not the old id.
  for (const [plantId, perennialId] of PLANTS_NOW_PERENNIALS) {
    state.notes = movePlantNotes(state.notes, plantId, perennialId)
  }

  const fertilize = raw.fertilize
  if (isRecord(fertilize)) {
    if (typeof fertilize.enabled === 'boolean') state.fertilize.enabled = fertilize.enabled
    if (isValidFertilizeWeeks(fertilize.everyWeeks)) {
      state.fertilize.everyWeeks = fertilize.everyWeeks
    }
  }
  state.hydroponics = sanitizeHydroponics(raw.hydroponics)
  return state
}

/** Loads saved state. Missing, corrupt or invalid data falls back to defaults; never throws. */
export function loadState(storage: StorageLike | undefined = browserStorage()): AppState {
  if (!storage) return defaultState()
  try {
    const text = storage.getItem(STORAGE_KEY)
    if (text === null) return defaultState()
    return sanitizeState(JSON.parse(text))
  } catch {
    return defaultState()
  }
}

/** Saves state. Returns false if it could not be saved (e.g. storage full or blocked). */
export function saveState(
  state: AppState,
  storage: StorageLike | undefined = browserStorage(),
): boolean {
  if (!storage) return false
  const { lastFrost, firstFrost } = state.settings
  const data: AppState = {
    settings: { lastFrost, firstFrost },
    selectedPlantIds: state.selectedPlantIds,
    fallCropPlantIds: state.fallCropPlantIds,
    perennialIds: state.perennialIds,
    view: state.view,
    done: state.done,
    showCompleted: state.showCompleted,
    // Empty notes (e.g. a field typed into and cleared) aren't stored.
    notes: pruneNotes(state.notes),
    fertilize: { enabled: state.fertilize.enabled, everyWeeks: state.fertilize.everyWeeks },
    // Notes are kept as typed, even when blank: the plant itself is the user's choice.
    hydroponics: {
      units: state.hydroponics.units,
      plants: state.hydroponics.plants,
      notes: state.hydroponics.notes,
    },
    customPlants: state.customPlants,
    customPerennials: state.customPerennials,
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

/** The last frost date lookup, kept apart from AppState since it is only a cache. */
export const FROST_LOOKUP_KEY = 'garden-planner:frost-lookup:v1'

/** Loads the saved frost date lookup. Missing, corrupt or invalid data gives undefined. */
export function loadFrostLookupCache(
  storage: StorageLike | undefined = browserStorage(),
): FrostLookupCache | undefined {
  if (!storage) return undefined
  try {
    const text = storage.getItem(FROST_LOOKUP_KEY)
    return text === null ? undefined : sanitizeFrostCache(JSON.parse(text))
  } catch {
    return undefined
  }
}

/** Saves a frost date lookup, replacing any earlier one. Returns false if it couldn't be saved. */
export function saveFrostLookupCache(
  cache: FrostLookupCache,
  storage: StorageLike | undefined = browserStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(FROST_LOOKUP_KEY, JSON.stringify(cache))
    return true
  } catch {
    return false
  }
}
