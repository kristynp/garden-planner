// The only module that touches localStorage. Everything else reads and writes app state
// through loadState/saveState, so the backing store can be swapped out later.

import { isValidIsoDate, type IsoDate } from './dates'
import { PLANTS } from './plants'
import { DEFAULT_SAFETY_BUFFER_DAYS, MAX_SAFETY_BUFFER_DAYS } from './schedule'
import { isTaskKey } from './tasks'

export const STORAGE_KEY = 'garden-planner:v1'

/** Like schedule's Settings, but the frost dates may not be entered yet. */
export type StoredSettings = {
  lastFrost?: IsoDate
  firstFrost?: IsoDate
  safetyBufferDays: number
}

/** How the planting schedule is shown. */
export type ViewMode = 'list' | 'week' | 'month'

export type AppState = {
  settings: StoredSettings
  selectedPlantIds: string[]
  /** Optional in stored data (older saves don't have it); always set once loaded. */
  view: ViewMode
  /** Keys (see taskKey) of tasks marked done, without duplicates. Optional in older saves. */
  done: string[]
  /** Whether done tasks are shown (marked) instead of hidden. Optional in older saves. */
  showCompleted: boolean
}

/** The subset of the Web Storage API this module needs. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export function defaultState(): AppState {
  return {
    settings: { safetyBufferDays: DEFAULT_SAFETY_BUFFER_DAYS },
    selectedPlantIds: [],
    view: 'list',
    done: [],
    showCompleted: false,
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

function isValidBuffer(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_SAFETY_BUFFER_DAYS
  )
}

function isViewMode(value: unknown): value is ViewMode {
  return value === 'list' || value === 'week' || value === 'month'
}

/** The stored view, migrating 'calendar' (the month grid's old name) to 'month'. */
function storedViewMode(value: unknown): ViewMode | undefined {
  if (value === 'calendar') return 'month'
  return isViewMode(value) ? value : undefined
}

const KNOWN_PLANT_IDS = new Set(PLANTS.map((p) => p.id))

/** Validates each field separately, so one bad value doesn't discard the rest. */
function sanitize(raw: unknown): AppState {
  const state = defaultState()
  if (!isRecord(raw)) return state

  const settings = raw.settings
  if (isRecord(settings)) {
    if (isValidIsoDate(settings.lastFrost)) state.settings.lastFrost = settings.lastFrost
    if (isValidIsoDate(settings.firstFrost)) state.settings.firstFrost = settings.firstFrost
    if (isValidBuffer(settings.safetyBufferDays)) {
      state.settings.safetyBufferDays = settings.safetyBufferDays
    }
  }

  if (Array.isArray(raw.selectedPlantIds)) {
    const ids = raw.selectedPlantIds.filter(
      (id): id is string => typeof id === 'string' && KNOWN_PLANT_IDS.has(id),
    )
    state.selectedPlantIds = [...new Set(ids)]
  }

  state.view = storedViewMode(raw.view) ?? state.view

  if (Array.isArray(raw.done)) state.done = [...new Set(raw.done.filter(isTaskKey))]
  if (typeof raw.showCompleted === 'boolean') state.showCompleted = raw.showCompleted
  return state
}

/** Loads saved state. Missing, corrupt or invalid data falls back to defaults; never throws. */
export function loadState(storage: StorageLike | undefined = browserStorage()): AppState {
  if (!storage) return defaultState()
  try {
    const text = storage.getItem(STORAGE_KEY)
    if (text === null) return defaultState()
    return sanitize(JSON.parse(text))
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
  const { lastFrost, firstFrost, safetyBufferDays } = state.settings
  const data: AppState = {
    settings: { lastFrost, firstFrost, safetyBufferDays },
    selectedPlantIds: state.selectedPlantIds,
    view: state.view,
    done: state.done,
    showCompleted: state.showCompleted,
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
