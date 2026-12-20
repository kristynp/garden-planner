// A full backup of everything the app keeps (frost dates, plants, done tasks, fertilizing,
// notes and hydroponics) as a JSON file, and reading one back. Pure functions only; the
// Setup page's "Back up and restore" card reads and writes the files, and lib/backupMerge
// merges a backup into the current data.
//
// Version 6 files ({ kind: 'backup' }) hold everything, including the user's own plants and
// perennials. Version 5 files are the same without the user's own perennials, version 4
// files are also without perennials in the garden, and version 3 files are also without the
// user's own plants; all still restore. The older notes-only files
// ({ kind: 'notes' }, versions 1 and 2; see lib/notesBackup) still restore: they read as a
// backup with only notes (and hydroponics notes and plants).

import type { IsoDate } from './dates'
import type { Perennial } from './perennials'
import type { Plant } from './plants'
import { isValidFertilizeWeeks, type FertilizeSettings } from './fertilize'
import { sanitizeHydroponics, type HydroponicsState } from './hydroponics'
import { BACKUP_APP, BACKUP_ERRORS, NOTES_BACKUP_KIND, parseNotesBackup } from './notesBackup'
import type { Notes } from './notes'
import { sanitizeState, type AppState, type StoredSettings } from './storage'

export { BACKUP_ERRORS, MAX_BACKUP_BYTES } from './notesBackup'

const BACKUP_KIND = 'backup'
export const BACKUP_VERSION = 6
/**
 * Full-backup versions that can still be restored: 5 has no custom perennials, 4 has no
 * perennials at all, and 3 has no custom plants either.
 */
const READABLE_VERSIONS: readonly unknown[] = [3, 4, 5, 6]

/** "garden-planner-backup-2026-12-07.json", named for the day it was saved. */
export function backupFileName(today: IsoDate): string {
  return `garden-planner-backup-${today}.json`
}

/**
 * The backup file's text: pretty-printed JSON with every part of the app state, saved the
 * same way as in the browser (see saveState). The ZIP lookup's cache isn't part of the
 * state, so it isn't included.
 */
export function buildBackup(state: AppState, today: IsoDate): string {
  const { settings, selectedPlantIds, fallCropPlantIds, perennialIds, view, done, showCompleted } =
    state
  const data: AppState = {
    settings: { lastFrost: settings.lastFrost, firstFrost: settings.firstFrost },
    selectedPlantIds,
    fallCropPlantIds,
    perennialIds,
    view,
    done,
    showCompleted,
    notes: state.notes,
    fertilize: { enabled: state.fertilize.enabled, everyWeeks: state.fertilize.everyWeeks },
    hydroponics: {
      units: state.hydroponics.units,
      plants: state.hydroponics.plants,
      notes: state.hydroponics.notes,
    },
    customPlants: state.customPlants,
    customPerennials: state.customPerennials,
  }
  const backup = { app: BACKUP_APP, kind: BACKUP_KIND, version: BACKUP_VERSION, exportedOn: today, data }
  return JSON.stringify(backup, null, 2) + '\n'
}

/**
 * What a backup holds, checked. Every part is there, but may be empty: an older notes-only
 * file has only notes. Only fertilizing settings the file actually has are set, so a
 * partial file never brings in defaults that would clash with the user's settings. The view
 * and Show completed aren't restored (they're how this browser shows the plan), so they're
 * left out.
 */
export type BackupData = {
  settings: StoredSettings
  selectedPlantIds: string[]
  fallCropPlantIds: string[]
  /** Perennials in the garden (see lib/perennials); none in version 4 and older files. */
  perennialIds: string[]
  done: string[]
  fertilize: Partial<FertilizeSettings>
  notes: Notes
  hydroponics: HydroponicsState
  /** The user's own plants (see lib/customPlants); none in version 3 and older files. */
  customPlants: Plant[]
  /** The user's own perennials (see lib/customPerennials); none in version 5 and older files. */
  customPerennials: Perennial[]
}

export type ParsedFullBackup = { ok: true; data: BackupData } | { ok: false; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A backup with nothing in it. */
export function emptyBackupData(): BackupData {
  return {
    settings: {},
    selectedPlantIds: [],
    fallCropPlantIds: [],
    perennialIds: [],
    done: [],
    fertilize: {},
    notes: {},
    hydroponics: { units: [], plants: [], notes: '' },
    customPlants: [],
    customPerennials: [],
  }
}

/** The fertilizing settings a file has, each checked on its own. */
function parseFertilize(raw: unknown): Partial<FertilizeSettings> {
  if (!isRecord(raw)) return {}
  const result: Partial<FertilizeSettings> = {}
  if (typeof raw.enabled === 'boolean') result.enabled = raw.enabled
  if (isValidFertilizeWeeks(raw.everyWeeks)) result.everyWeeks = raw.everyWeeks
  return result
}

/** Renumbers an "entry" slot's plant id by `ids`; any other value is left as it is. */
function renumberSlot(slot: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (!isRecord(slot) || slot.kind !== 'entry' || typeof slot.id !== 'string') return slot
  const id = ids.get(slot.id)
  return id === undefined ? null : { kind: 'entry', id }
}

function renumberSlots(slots: unknown, ids: ReadonlyMap<string, string>): unknown {
  return Array.isArray(slots) ? slots.map((slot) => renumberSlot(slot, ids)) : slots
}

/**
 * A backup's hydroponics, checked as on load (sanitizeHydroponics). The merge gives plants
 * new ids anyway, so every plant first gets a valid one ("p1", "p2", … in file order) and the
 * units' slots are renumbered to match: a hand-edited file whose plants lack "p<n>" ids
 * keeps them, and their slots, instead of losing them in sanitizing.
 */
function parseHydroponics(raw: unknown): HydroponicsState {
  if (!isRecord(raw)) return sanitizeHydroponics(undefined)
  const ids = new Map<string, string>()
  const plants = Array.isArray(raw.plants)
    ? raw.plants.map((plant: unknown, i) => {
        if (!isRecord(plant)) return plant
        const id = `p${i + 1}`
        if (typeof plant.id === 'string' && !ids.has(plant.id)) ids.set(plant.id, id)
        return { ...plant, id }
      })
    : raw.plants
  const units = Array.isArray(raw.units)
    ? raw.units.map((unit: unknown) =>
        isRecord(unit) ? { ...unit, slots: renumberSlots(unit.slots, ids) } : unit,
      )
    : isRecord(raw.units)
      ? { low: renumberSlots(raw.units.low, ids), high: renumberSlots(raw.units.high, ids) }
      : raw.units
  return sanitizeHydroponics({ notes: raw.notes, plants, units })
}

/**
 * A version 3 to 6 backup's data, every part checked the same way as on load. The plants
 * and perennials chosen are checked against the file's own custom ones (no custom plants in
 * version 3, no custom perennials before version 6); version 3 and 4 files have no
 * perennials, so theirs read as none.
 */
function parseData(raw: Record<string, unknown>): BackupData {
  const state = sanitizeState(raw)
  return {
    settings: state.settings,
    selectedPlantIds: state.selectedPlantIds,
    fallCropPlantIds: state.fallCropPlantIds,
    perennialIds: state.perennialIds,
    done: state.done,
    fertilize: parseFertilize(raw.fertilize),
    notes: state.notes,
    hydroponics: parseHydroponics(raw.hydroponics),
    customPlants: state.customPlants,
    customPerennials: state.customPerennials,
  }
}

/**
 * Reads a backup file's text: a full backup (version 6, 5 without custom perennials, 4
 * without perennials, or 3 without custom plants either), or an older notes-only backup
 * (versions 1 and 2), which reads as a backup with only notes. Text that isn't JSON
 * couldn't be read; anything else that isn't a backup is rejected with a plain-language
 * error. Everything is sanitized as on load, so bad entries are dropped and the rest kept.
 */
export function parseBackup(text: string): ParsedFullBackup {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return { ok: false, error: BACKUP_ERRORS.unreadable }
  }
  if (!isRecord(file) || file.app !== BACKUP_APP) return { ok: false, error: BACKUP_ERRORS.notBackup }
  if (file.kind === NOTES_BACKUP_KIND) {
    const parsed = parseNotesBackup(text)
    if (!parsed.ok) return parsed
    const data = emptyBackupData()
    data.notes = parsed.notes
    if (parsed.hydroponics !== undefined) {
      data.hydroponics = { ...data.hydroponics, ...parsed.hydroponics }
    }
    return { ok: true, data }
  }
  if (file.kind !== BACKUP_KIND) return { ok: false, error: BACKUP_ERRORS.notBackup }
  const { version } = file
  if (typeof version === 'number' && Number.isInteger(version) && version > BACKUP_VERSION) {
    return { ok: false, error: BACKUP_ERRORS.newerVersion }
  }
  if (!READABLE_VERSIONS.includes(version) || !isRecord(file.data)) {
    return { ok: false, error: BACKUP_ERRORS.notBackup }
  }
  return { ok: true, data: parseData(file.data) }
}
