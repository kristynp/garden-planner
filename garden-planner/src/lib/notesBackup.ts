// Backing up notes to a JSON file and restoring them from one. Pure functions only; the
// Notes page's Backup card reads and writes the files.
//
// Version 1 files hold the year notes. Version 2 adds `hydroponics`: the hydroponics
// general notes and plant list (with each plant's notes), but not the units' slots. Both
// versions restore; a version 1 file restores exactly as before.

import type { IsoDate } from './dates'
import {
  hasHydroNotes,
  hydroRestoreConflicts,
  sanitizeHydroponics,
  type HydroNotes,
  type HydroponicsState,
} from './hydroponics'
import { pruneNotes, sanitizeNotes, type Notes } from './notes'

const BACKUP_APP = 'garden-planner'
const BACKUP_KIND = 'notes'
export const BACKUP_VERSION = 2

/** Versions this app can restore. */
const READABLE_VERSIONS: readonly number[] = [1, 2]

/** How the hydroponics notes are named in messages: "notes for 2026 and hydroponics". */
export const HYDROPONICS_ITEM = 'hydroponics'

/** Files larger than this are rejected before being read. Real backups are far smaller. */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024

export const BACKUP_ERRORS = {
  notBackup: "This file isn't a Garden planner notes backup.",
  unreadable: "This file couldn't be read.",
  newerVersion:
    'This backup was made by a newer version of Garden planner, so it can’t be restored here.',
  tooLarge: 'This file is too large to be a Garden planner notes backup.',
} as const

export const NO_NOTES_IN_BACKUP = 'That backup has no notes.'
export const RESTORE_CANCELLED = 'Restore cancelled; nothing changed.'

/** "garden-planner-notes-2026-12-07.json", named for the day it was saved. */
export function notesBackupFileName(today: IsoDate): string {
  return `garden-planner-notes-${today}.json`
}

/**
 * The backup file's text: pretty-printed JSON with the year notes (minus empty entries) and
 * the hydroponics notes. The units' slots aren't included: they're a layout of what's
 * growing now, not notes, and they'd point at plants by ids that mean nothing elsewhere.
 */
export function buildNotesBackup(notes: Notes, today: IsoDate, hydroponics?: HydroNotes): string {
  const backup = {
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedOn: today,
    notes: pruneNotes(notes),
    hydroponics: {
      notes: hydroponics?.notes ?? '',
      plants: (hydroponics?.plants ?? []).map(({ id, name, notes: plantNotes }) => ({
        id,
        name,
        notes: plantNotes,
      })),
    },
  }
  return JSON.stringify(backup, null, 2) + '\n'
}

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
  if (!isRecord(data) || data.app !== BACKUP_APP || data.kind !== BACKUP_KIND) {
    return { ok: false, error: BACKUP_ERRORS.notBackup }
  }
  const { version } = data
  if (typeof version === 'number' && Number.isInteger(version) && version > BACKUP_VERSION) {
    return { ok: false, error: BACKUP_ERRORS.newerVersion }
  }
  if (typeof version !== 'number' || !READABLE_VERSIONS.includes(version) || !isRecord(data.notes)) {
    return { ok: false, error: BACKUP_ERRORS.notBackup }
  }
  const notes = sanitizeNotes(data.notes)
  const hydroponics = version >= 2 ? parseHydroNotes(data.hydroponics) : undefined
  return hydroponics === undefined ? { ok: true, notes } : { ok: true, notes, hydroponics }
}

/** What restoring a backup would do: add `newYears`, and replace `conflictYears`. */
export type RestorePlan = {
  /** Years in the backup with no notes here; added without asking. Oldest first. */
  newYears: string[]
  /** Years in the backup that already have notes here; replaced only if confirmed. */
  conflictYears: string[]
  /**
   * The backup's hydroponics notes, if it has any: 'new' when merging them replaces no
   * text here (done without asking, like a new year), 'conflict' when it would replace
   * some (only if confirmed, like a year that already has notes). See restoreHydroNotes.
   */
  hydroponics?: 'new' | 'conflict'
}

/**
 * Sorts the backup's years into new ones and ones that would overwrite notes here. A year
 * that exists here but is empty (a field typed into and cleared) counts as new.
 */
export function planRestore(current: Notes, backup: Notes): RestorePlan {
  const kept = pruneNotes(current)
  const years = Object.keys(backup).sort()
  return {
    newYears: years.filter((y) => !Object.hasOwn(kept, y)),
    conflictYears: years.filter((y) => Object.hasOwn(kept, y)),
  }
}

/** planRestore, plus what restoring the backup's hydroponics notes would do. */
export function planFullRestore(
  current: { notes: Notes; hydroponics: HydroponicsState },
  backup: BackupContents,
): RestorePlan {
  const plan = planRestore(current.notes, backup.notes)
  if (backup.hydroponics === undefined) return plan
  const hydroponics = hydroRestoreConflicts(current.hydroponics, backup.hydroponics)
    ? 'conflict'
    : 'new'
  return { ...plan, hydroponics }
}

/** Whether a plan would restore nothing at all. */
export function isEmptyPlan(plan: RestorePlan): boolean {
  return (
    plan.newYears.length === 0 && plan.conflictYears.length === 0 && plan.hydroponics === undefined
  )
}

/** Whether a plan would replace anything, so the user must be asked first. */
export function hasConflicts(plan: RestorePlan): boolean {
  return conflictItems(plan).length > 0
}

/** Everything a plan restores, years oldest first, then "hydroponics". */
export function restoredItems(plan: RestorePlan): string[] {
  const years = [...plan.newYears, ...plan.conflictYears].sort()
  return plan.hydroponics === undefined ? years : [...years, HYDROPONICS_ITEM]
}

/** What a plan would replace: its conflict years, then "hydroponics" if that conflicts. */
function conflictItems(plan: RestorePlan): string[] {
  return plan.hydroponics === 'conflict'
    ? [...plan.conflictYears, HYDROPONICS_ITEM]
    : plan.conflictYears
}

/** Returns new notes with each of `years` swapped, whole, for the backup's notes. */
export function restoreYears(current: Notes, backup: Notes, years: readonly string[]): Notes {
  const result: Notes = { ...current }
  for (const year of years) {
    if (Object.hasOwn(backup, year)) result[year] = backup[year]
  }
  return result
}

/** "2026", "2025 and 2026", "2024, 2025 and 2026". */
export function formatYearList(years: readonly string[]): string {
  if (years.length <= 1) return years.join('')
  return `${years.slice(0, -1).join(', ')} and ${years[years.length - 1]}`
}

/** "Restored notes for 2025 and 2026." or "Restored notes for 2026 and hydroponics." */
export function restoredMessage(items: readonly string[]): string {
  return `Restored notes for ${formatYearList(items)}.`
}

/**
 * "This backup has notes for 2025 and 2026. You already have notes for 2026 here." Hydroponics
 * notes are named as "hydroponics", after the years.
 */
export function conflictMessage(plan: RestorePlan): string {
  return (
    `This backup has notes for ${formatYearList(restoredItems(plan))}. ` +
    `You already have notes for ${formatYearList(conflictItems(plan))} here.`
  )
}

/** "Replace notes for 2026 with the backup" */
export function replaceButtonLabel(plan: RestorePlan): string {
  return `Replace notes for ${formatYearList(conflictItems(plan))} with the backup`
}

/** Whether two plans would replace the same things. Expects sorted `conflictYears`, as planRestore returns them. */
export function sameConflicts(a: RestorePlan, b: RestorePlan): boolean {
  const before = conflictItems(a)
  const after = conflictItems(b)
  return before.length === after.length && before.every((item, i) => item === after[i])
}

/**
 * Says how what would be replaced changed since the confirmation was shown, e.g.
 * "Your notes changed while this was open: you now also have notes for 2025."
 */
export function conflictsChangedMessage(before: RestorePlan, after: RestorePlan): string {
  const beforeItems = conflictItems(before)
  const afterItems = conflictItems(after)
  const added = afterItems.filter((y) => !beforeItems.includes(y))
  const removed = beforeItems.filter((y) => !afterItems.includes(y))
  const parts: string[] = []
  if (added.length > 0) parts.push(`you now also have notes for ${formatYearList(added)}`)
  if (removed.length > 0) parts.push(`you no longer have notes for ${formatYearList(removed)}`)
  return `Your notes changed while this was open: ${parts.join(', and ')}.`
}
