// Reading the older notes-only backup files, which the app no longer writes: full backups
// (lib/backup) replaced them, and still restore them. Pure functions only.
//
// Version 1 files hold the year notes. Version 2 adds `hydroponics`: the hydroponics
// general notes and plant list (with each plant's notes), but not the units' slots.

import { hasHydroNotes, sanitizeHydroponics, type HydroNotes } from './hydroponics'
import { sanitizeNotes, type Notes } from './notes'

/** The `app` field of every backup file. */
export const BACKUP_APP = 'garden-planner'
/** The `kind` field of a notes-only backup. */
export const NOTES_BACKUP_KIND = 'notes'
const NOTES_BACKUP_VERSION = 2

/** Versions this app can restore. */
const READABLE_VERSIONS: readonly number[] = [1, 2]

/** Files larger than this are rejected before being read. Real backups are far smaller. */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024

export const BACKUP_ERRORS = {
  notBackup: "This file isn't a Garden planner backup.",
  unreadable: "This file couldn't be read.",
  newerVersion:
    'This backup was made by a newer version of Garden planner, so it can’t be restored here.',
  tooLarge: 'This file is too large to be a Garden planner backup.',
} as const

/** A readable backup: year notes, and hydroponics notes when the backup has any. */
export type BackupContents = { notes: Notes; hydroponics?: HydroNotes }

export type ParsedBackup = ({ ok: true } & BackupContents) | { ok: false; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The hydroponics notes in a version 2 backup, checked the same way as on load
 * (sanitizeHydroponics). Undefined when there are none.
 */
function parseHydroNotes(raw: unknown): HydroNotes | undefined {
  if (!isRecord(raw)) return undefined
  // Restore assigns new ids anyway, so give every plant a valid one first: a hand-edited file
  // whose plants lack "p<n>" ids keeps them instead of losing them in sanitizing.
  const rawPlants = Array.isArray(raw.plants)
    ? raw.plants.map((p: unknown, i) => (isRecord(p) ? { ...p, id: `p${i + 1}` } : p))
    : raw.plants
  const { notes, plants } = sanitizeHydroponics({ notes: raw.notes, plants: rawPlants })
  const hydro = { notes, plants }
  return hasHydroNotes(hydro) ? hydro : undefined
}

/**
 * Reads a backup file's text. Text that isn't JSON couldn't be read; JSON that isn't a
 * version 1 or 2 notes backup is rejected with a plain-language error. The notes are
 * sanitized as on load, so bad entries are dropped and the rest kept. Version 1 files have
 * no hydroponics notes; in version 2, bad hydroponics data is dropped, not an error.
 */
export function parseNotesBackup(text: string): ParsedBackup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: BACKUP_ERRORS.unreadable }
  }
  if (!isRecord(data) || data.app !== BACKUP_APP || data.kind !== NOTES_BACKUP_KIND) {
    return { ok: false, error: BACKUP_ERRORS.notBackup }
  }
  const { version } = data
  if (typeof version === 'number' && Number.isInteger(version) && version > NOTES_BACKUP_VERSION) {
    return { ok: false, error: BACKUP_ERRORS.newerVersion }
  }
  if (typeof version !== 'number' || !READABLE_VERSIONS.includes(version) || !isRecord(data.notes)) {
    return { ok: false, error: BACKUP_ERRORS.notBackup }
  }
  const notes = sanitizeNotes(data.notes)
  const hydroponics = version >= 2 ? parseHydroNotes(data.hydroponics) : undefined
  return hydroponics === undefined ? { ok: true, notes } : { ok: true, notes, hydroponics }
}
