// Backing up notes to a JSON file and restoring them from one. Pure functions only; the
// Notes page's Backup card reads and writes the files.

import type { IsoDate } from './dates'
import { pruneNotes, sanitizeNotes, type Notes } from './notes'

const BACKUP_APP = 'garden-planner'
const BACKUP_KIND = 'notes'
export const BACKUP_VERSION = 1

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

/** The backup file's text: pretty-printed JSON with the notes, minus empty entries. */
export function buildNotesBackup(notes: Notes, today: IsoDate): string {
  const backup = {
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedOn: today,
    notes: pruneNotes(notes),
  }
  return JSON.stringify(backup, null, 2) + '\n'
}

export type ParsedBackup = { ok: true; notes: Notes } | { ok: false; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Reads a backup file's text. Text that isn't JSON couldn't be read; JSON that isn't a
 * version 1 notes backup is rejected with a plain-language error. The notes are sanitized
 * as on load, so bad entries are dropped and the rest kept.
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
  if (version !== BACKUP_VERSION || !isRecord(data.notes)) {
    return { ok: false, error: BACKUP_ERRORS.notBackup }
  }
  return { ok: true, notes: sanitizeNotes(data.notes) }
}

/** What restoring a backup would do: add `newYears`, and replace `conflictYears`. */
export type RestorePlan = {
  /** Years in the backup with no notes here; added without asking. Oldest first. */
  newYears: string[]
  /** Years in the backup that already have notes here; replaced only if confirmed. */
  conflictYears: string[]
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

/** "Restored notes for 2025 and 2026." */
export function restoredMessage(years: readonly string[]): string {
  return `Restored notes for ${formatYearList(years)}.`
}

/** "This backup has notes for 2025 and 2026. You already have notes for 2026 here." */
export function conflictMessage(plan: RestorePlan): string {
  const all = [...plan.newYears, ...plan.conflictYears].sort()
  return (
    `This backup has notes for ${formatYearList(all)}. ` +
    `You already have notes for ${formatYearList(plan.conflictYears)} here.`
  )
}

/** "Replace notes for 2026 with the backup" */
export function replaceButtonLabel(plan: RestorePlan): string {
  return `Replace notes for ${formatYearList(plan.conflictYears)} with the backup`
}

/** Whether two plans would replace the same years. Expects sorted `conflictYears`, as planRestore returns them. */
export function sameConflicts(a: RestorePlan, b: RestorePlan): boolean {
  return (
    a.conflictYears.length === b.conflictYears.length &&
    a.conflictYears.every((year, i) => year === b.conflictYears[i])
  )
}

/**
 * Says how the years that would be replaced changed since the confirmation was shown, e.g.
 * "Your notes changed while this was open: you now also have notes for 2025."
 */
export function conflictsChangedMessage(before: RestorePlan, after: RestorePlan): string {
  const added = after.conflictYears.filter((y) => !before.conflictYears.includes(y))
  const removed = before.conflictYears.filter((y) => !after.conflictYears.includes(y))
  const parts: string[] = []
  if (added.length > 0) parts.push(`you now also have notes for ${formatYearList(added)}`)
  if (removed.length > 0) parts.push(`you no longer have notes for ${formatYearList(removed)}`)
  return `Your notes changed while this was open: ${parts.join(', and ')}.`
}
