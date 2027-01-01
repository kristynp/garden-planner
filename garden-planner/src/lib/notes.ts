// Year-to-year garden notes: general notes and what to change, per season year and plant.
// Pure functions only; the Notes page and the storage module call these.

import { isValidIsoDate, type IsoDate } from './dates'
import { BUILT_IN_CATALOG, type PlantCatalog } from './catalog'

/** Notes for one plant in one season. */
export type PlantNote = { worked: string; change: string }

/** Notes for one season year: general notes plus notes per plant id. */
export type YearNotes = { general: string; plants: Record<string, PlantNote> }

/** All notes, keyed by a 4-digit season year such as "2027". */
export type Notes = Record<string, YearNotes>

/** The most characters kept in one note field. Generous; it only guards against junk. */
export const MAX_NOTE_LENGTH = 20_000

const YEAR_PATTERN = /^\d{4}$/

export function isSeasonYear(value: unknown): value is string {
  return typeof value === 'string' && YEAR_PATTERN.test(value)
}

/**
 * The season the user is planning: the year of the last spring frost if one is entered,
 * otherwise the year of today's date.
 */
export function currentSeasonYear(lastFrost: IsoDate | undefined, today: IsoDate): string {
  const date = lastFrost !== undefined && isValidIsoDate(lastFrost) ? lastFrost : today
  return date.slice(0, 4)
}

/** Every year that has notes, plus the current season year, newest first, no duplicates. */
export function yearOptions(notes: Notes, currentYear: string): string[] {
  const years = new Set([currentYear, ...Object.keys(notes)])
  // Four-digit years sort the same as strings and as numbers.
  return [...years].sort().reverse()
}

function isBlank(text: string): boolean {
  return text.trim() === ''
}

function isEmptyPlantNote(note: PlantNote): boolean {
  return isBlank(note.worked) && isBlank(note.change)
}

/**
 * A plant to show on the Notes page. Unknown ids (no longer in the catalog) use the id.
 * `perennial` is set for perennials (see lib/perennials), which the page tags as such.
 */
export type NotesPlant = { id: string; name: string; perennial?: true }

/**
 * The plants to show for a year: the plants in the garden (see gardenPlantIds: chosen for
 * spring, fall or both), the perennials in the garden, plus any plant or perennial with
 * notes that year, alphabetical by name (as in the plant list). Plants with notes that are
 * no longer in the catalog come last, named by their id, so the user's text is never hidden.
 */
export function plantsForYear(
  notes: Notes,
  year: string,
  gardenPlantIds: readonly string[],
  catalog: PlantCatalog = BUILT_IN_CATALOG,
  perennialIds: readonly string[] = [],
): NotesPlant[] {
  // Every plant entry counts, even a blank one: saved data never has blank entries (they're
  // pruned), so a blank one is being edited now, and must not vanish while the user types.
  const noted = Object.keys(notes[year]?.plants ?? {})
  const wanted = new Set([...gardenPlantIds, ...perennialIds, ...noted])
  const plants: NotesPlant[] = catalog.plants
    .filter((p) => wanted.has(p.id))
    .map((p) => ({ id: p.id, name: p.name }))
  const perennials: NotesPlant[] = catalog.perennials.filter((p) => wanted.has(p.id)).map((p) => ({
    id: p.id,
    name: p.name,
    perennial: true,
  }))
  // Stable, so equal names keep the plant list's order, then perennials.
  const known = [...plants, ...perennials].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  )
  const knownIds = new Set(known.map((p) => p.id))
  const unknown: NotesPlant[] = noted
    .filter((id) => !knownIds.has(id))
    .sort()
    .map((id) => ({ id, name: id }))
  return [...known, ...unknown]
}

/** Years before `year` that have notes, newest first. */
function earlierYears(notes: Notes, year: string): string[] {
  return Object.keys(notes)
    .filter((y) => y < year)
    .sort()
    .reverse()
}

export type EarlierPlantNote = PlantNote & { year: string }

/** A plant's notes from years before `year`, newest first, skipping empty ones. */
export function earlierPlantNotes(notes: Notes, year: string, plantId: string): EarlierPlantNote[] {
  const result: EarlierPlantNote[] = []
  for (const y of earlierYears(notes, year)) {
    const plants = notes[y].plants
    const note = Object.hasOwn(plants, plantId) ? plants[plantId] : undefined
    if (note && !isEmptyPlantNote(note)) result.push({ year: y, ...note })
  }
  return result
}

export type EarlierGeneralNote = { year: string; general: string }

/** General season notes from years before `year`, newest first, skipping empty ones. */
export function earlierGeneralNotes(notes: Notes, year: string): EarlierGeneralNote[] {
  return earlierYears(notes, year)
    .filter((y) => !isBlank(notes[y].general))
    .map((y) => ({ year: y, general: notes[y].general }))
}

function emptyYear(): YearNotes {
  return { general: '', plants: {} }
}

/** Returns new notes with a year's general notes set. */
export function setGeneralNote(notes: Notes, year: string, text: string): Notes {
  const current = notes[year] ?? emptyYear()
  return { ...notes, [year]: { ...current, general: text } }
}

/** Returns new notes with one field of a plant's notes for a year set. */
export function setPlantNote(
  notes: Notes,
  year: string,
  plantId: string,
  field: keyof PlantNote,
  text: string,
): Notes {
  const current = notes[year] ?? emptyYear()
  const note = Object.hasOwn(current.plants, plantId)
    ? current.plants[plantId]
    : { worked: '', change: '' }
  return {
    ...notes,
    [year]: { ...current, plants: { ...current.plants, [plantId]: { ...note, [field]: text } } },
  }
}

/**
 * Returns new notes without any of `plantId`'s notes, in every year. Everything else is
 * kept as it is (saving prunes what's left empty).
 */
export function removePlantNotes(notes: Notes, plantId: string): Notes {
  const result: Notes = {}
  for (const [year, yearNotes] of Object.entries(notes)) {
    const plants: Record<string, PlantNote> = Object.fromEntries(
      Object.entries(yearNotes.plants).filter(([id]) => id !== plantId),
    )
    result[year] = { general: yearNotes.general, plants }
  }
  return result
}

/** `a` and `b` joined by a blank line, skipping either if blank. */
function joinNoteText(a: string, b: string): string {
  if (isBlank(a)) return b
  if (isBlank(b)) return a
  return `${a}\n\n${b}`
}

/**
 * Returns new notes with `fromId`'s notes moved to `toId`, in every year (for a plant whose
 * id changed). If a year has notes under both ids, the texts are joined, `toId`'s first, so
 * nothing the user typed is lost. Everything else is kept as it is.
 */
export function movePlantNotes(notes: Notes, fromId: string, toId: string): Notes {
  if (fromId === toId) return notes
  const result: Notes = {}
  for (const [year, yearNotes] of Object.entries(notes)) {
    const plants = yearNotes.plants
    if (!Object.hasOwn(plants, fromId)) {
      result[year] = yearNotes
      continue
    }
    const from = plants[fromId]
    const to = Object.hasOwn(plants, toId) ? plants[toId] : undefined
    const moved: PlantNote = to
      ? { worked: joinNoteText(to.worked, from.worked), change: joinNoteText(to.change, from.change) }
      : from
    // fromEntries, not assignment, so an id such as "__proto__" stays a plain key.
    const rest = Object.entries(plants).filter(([id]) => id !== fromId && id !== toId)
    result[year] = {
      general: yearNotes.general,
      plants: Object.fromEntries([...rest, [toId, moved]]),
    }
  }
  return result
}

/** Drops plants with only blank notes, then years with nothing left. */
export function pruneNotes(notes: Notes): Notes {
  const result: Notes = {}
  for (const [year, yearNotes] of Object.entries(notes)) {
    // fromEntries, not assignment, so an id such as "__proto__" stays a plain key.
    const plants: Record<string, PlantNote> = Object.fromEntries(
      Object.entries(yearNotes.plants).filter(([, note]) => !isEmptyPlantNote(note)),
    )
    if (!isBlank(yearNotes.general) || Object.keys(plants).length > 0) {
      result[year] = { general: yearNotes.general, plants }
    }
  }
  return result
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A stored text field: a string, cut to MAX_NOTE_LENGTH; anything else is empty. */
function noteText(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, MAX_NOTE_LENGTH) : ''
}

/**
 * Notes from stored data. Keeps 4-digit years only; keeps every plant id, even ones no
 * longer in the catalog, so the user's text is never lost; empties fields that aren't
 * strings; caps their length; and prunes what is left empty.
 */
export function sanitizeNotes(raw: unknown): Notes {
  if (!isRecord(raw)) return {}
  const notes: Notes = {}
  for (const [year, rawYear] of Object.entries(raw)) {
    if (!isSeasonYear(year) || !isRecord(rawYear)) continue
    const rawPlants = isRecord(rawYear.plants) ? Object.entries(rawYear.plants) : []
    const plants: Record<string, PlantNote> = Object.fromEntries(
      rawPlants
        .filter((entry): entry is [string, Record<string, unknown>] => entry[0] !== '' && isRecord(entry[1]))
        .map(([id, note]) => [id, { worked: noteText(note.worked), change: noteText(note.change) }]),
    )
    notes[year] = { general: noteText(rawYear.general), plants }
  }
  return pruneNotes(notes)
}

/** The most characters (code points) in a plant row's note snippet, ellipsis included. */
export const SNIPPET_LENGTH = 40

/**
 * A one-line plain-text preview of a plant's note: the first non-blank field (notes,
 * then what to change), with runs of whitespace and line breaks joined into single spaces,
 * cut to `maxLength` code points with an ellipsis when longer. Empty when there's no note.
 */
export function noteSnippet(note: PlantNote | undefined, maxLength = SNIPPET_LENGTH): string {
  if (!note) return ''
  const text = [note.worked, note.change].find((field) => !isBlank(field)) ?? ''
  // Array.from splits by code point, so an emoji or other astral character is never halved.
  const chars = Array.from(text.trim().replace(/\s+/g, ' '))
  if (chars.length <= maxLength) return chars.join('')
  return `${chars.slice(0, Math.max(maxLength - 1, 0)).join('').trimEnd()}…`
}

/**
 * The short status shown on a plant's collapsed row, for example "No notes yet",
 * "Notes: Cages held up" or "Notes: Mulch early, 2 earlier years".
 */
export function plantNoteStatus(note: PlantNote | undefined, earlierYearCount: number): string {
  const snippet = noteSnippet(note)
  const current = snippet === '' ? 'No notes yet' : `Notes: ${snippet}`
  if (earlierYearCount <= 0) return current
  const years = earlierYearCount === 1 ? '1 earlier year' : `${earlierYearCount} earlier years`
  return `${current}, ${years}`
}
