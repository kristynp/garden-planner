// The user's hydroponic units (what grows in each slot) and their Hydroponics notes: general
// notes plus a list of plants, each with its own notes. Pure functions only; the Hydroponics
// page and the storage module call these.

import { formatRange, HYDRO_GROUP_LABELS, HYDRO_PLANTS, type HydroPlant } from './hydroPlants'
import {
  addUnit,
  clearUnitSlots,
  editUnit,
  removeUnit,
  sanitizeUnits,
  setUnitSlot,
  type GrowUnit,
  type Slot,
  type UnitSettings,
} from './hydroUnits'
import { MAX_NOTE_LENGTH } from './notes'

export type { Slot } from './hydroUnits'

/** The most characters in a plant name. Generous; it only guards against junk. */
export const MAX_PLANT_NAME_LENGTH = 60

/**
 * A plant in the Hydroponics notes' plant list. A name matching a catalog plant (ignoring
 * case) links it to the catalog (see entryCatalogPlant); any other name is the user's own plant.
 */
export type HydroPlantEntry = { id: string; name: string; notes: string }

export type HydroponicsState = {
  /** The user's units, in the order added (see lib/hydroUnits). */
  units: GrowUnit[]
  /** In the order added. */
  plants: HydroPlantEntry[]
  /** General notes about the user's hydroponics, as typed. */
  notes: string
}

export function defaultHydroponics(): HydroponicsState {
  return { units: [], plants: [], notes: '' }
}

const CATALOG_BY_ID: ReadonlyMap<string, HydroPlant> = new Map(HYDRO_PLANTS.map((p) => [p.id, p]))

export function hydroPlantById(id: string): HydroPlant | undefined {
  return CATALOG_BY_ID.get(id)
}

/** Trims a typed name and collapses runs of spaces. */
export function normalizePlantName(name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

function nameKey(name: string): string {
  return normalizePlantName(name).toLocaleLowerCase('en')
}

/** The catalog plant with this name, ignoring case and extra spaces. */
export function catalogPlantForName(name: string): HydroPlant | undefined {
  const key = nameKey(name)
  return HYDRO_PLANTS.find((p) => nameKey(p.name) === key)
}

/** The catalog plant an entry is linked to by its name, if any. */
export function entryCatalogPlant(entry: HydroPlantEntry): HydroPlant | undefined {
  return catalogPlantForName(entry.name)
}

/** The guide line for a catalog plant: "Low nutrient · EC 0.8–1.2 · pH 5.5–6.5". */
export function catalogPlantSummary(plant: HydroPlant): string {
  return `${HYDRO_GROUP_LABELS[plant.unit]} · EC ${formatRange(plant.ec, 1)} · pH ${formatRange(plant.ph, 1)}`
}

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })

/** Entries sorted by name, for display. */
export function sortedEntries(entries: readonly HydroPlantEntry[]): HydroPlantEntry[] {
  return [...entries].sort(byName)
}

/** The user's own plants (entries not linked to the catalog), sorted by name. */
export function customEntries(entries: readonly HydroPlantEntry[]): HydroPlantEntry[] {
  return sortedEntries(entries.filter((e) => entryCatalogPlant(e) === undefined))
}

/** A new id not used by any entry: "p1", "p2", … one more than the highest. */
export function nextEntryId(entries: readonly HydroPlantEntry[]): string {
  let max = 0
  for (const { id } of entries) {
    const match = /^p(\d+)$/.exec(id)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `p${max + 1}`
}

export const EMPTY_NAME_ERROR = 'Enter a plant name.'

export function duplicateNameError(name: string): string {
  return `${name} is already in your list.`
}

export type AddEntryResult =
  | { ok: true; state: HydroponicsState; entry: HydroPlantEntry }
  | { ok: false; error: string }

/**
 * Adds a plant by name. Empty names and names already in the list (ignoring case and extra
 * spaces) are refused with an error message. A catalog name takes the catalog's spelling.
 */
export function addEntry(state: HydroponicsState, typedName: string): AddEntryResult {
  const normalized = normalizePlantName(typedName).slice(0, MAX_PLANT_NAME_LENGTH)
  if (normalized === '') return { ok: false, error: EMPTY_NAME_ERROR }
  const existing = state.plants.find((e) => nameKey(e.name) === nameKey(normalized))
  if (existing !== undefined) return { ok: false, error: duplicateNameError(existing.name) }
  const name = catalogPlantForName(normalized)?.name ?? normalized
  const entry: HydroPlantEntry = { id: nextEntryId(state.plants), name, notes: '' }
  return { ok: true, state: { ...state, plants: [...state.plants, entry] }, entry }
}

/** Removes an entry. Slots holding it (the user's own plants) become empty. */
export function removeEntry(state: HydroponicsState, entryId: string): HydroponicsState {
  const clear = (slots: Slot[]) =>
    slots.map((s) => (s !== null && s.kind === 'entry' && s.id === entryId ? null : s))
  return {
    ...state,
    units: state.units.map((unit) => ({ ...unit, slots: clear(unit.slots) })),
    plants: state.plants.filter((e) => e.id !== entryId),
  }
}

/** How many slots, in all units, hold one of the user's own plants. */
export function slotsHoldingEntry(state: HydroponicsState, entryId: string): number {
  return state.units.reduce(
    (count, unit) =>
      count + unit.slots.filter((s) => s !== null && s.kind === 'entry' && s.id === entryId).length,
    0,
  )
}

/** Sets the general notes, as typed (only cut to MAX_NOTE_LENGTH). */
export function setGeneralNotes(state: HydroponicsState, notes: string): HydroponicsState {
  return { ...state, notes: notes.slice(0, MAX_NOTE_LENGTH) }
}

/** Sets an entry's notes, as typed (only cut to MAX_NOTE_LENGTH). */
export function setEntryNotes(
  state: HydroponicsState,
  entryId: string,
  notes: string,
): HydroponicsState {
  return {
    ...state,
    plants: state.plants.map((e) =>
      e.id === entryId ? { ...e, notes: notes.slice(0, MAX_NOTE_LENGTH) } : e,
    ),
  }
}

/** Puts a plant in (or empties) one slot of a unit. An index out of range changes nothing. */
export function setSlot(
  state: HydroponicsState,
  unitId: string,
  index: number,
  slot: Slot,
): HydroponicsState {
  return { ...state, units: setUnitSlot(state.units, unitId, index, slot) }
}

/** Empties every slot of one unit. Other units, the plant list and notes are unchanged. */
export function clearUnit(state: HydroponicsState, unitId: string): HydroponicsState {
  return { ...state, units: clearUnitSlots(state.units, unitId) }
}

/** Adds an empty unit at the end (settings already checked; see checkUnitFields). */
export function addHydroUnit(
  state: HydroponicsState,
  settings: UnitSettings,
): { state: HydroponicsState; unit: GrowUnit } {
  const added = addUnit(state.units, settings)
  return { state: { ...state, units: added.units }, unit: added.unit }
}

/** Changes a unit's settings, keeping each planted slot's position (see resizeSlots). */
export function editHydroUnit(
  state: HydroponicsState,
  unitId: string,
  settings: UnitSettings,
): HydroponicsState {
  return { ...state, units: editUnit(state.units, unitId, settings) }
}

export function removeHydroUnit(state: HydroponicsState, unitId: string): HydroponicsState {
  return { ...state, units: removeUnit(state.units, unitId) }
}

/** A slot as a <select> value: "" (empty), "catalog:<id>" or "entry:<id>". */
export function slotValue(slot: Slot): string {
  return slot === null ? '' : `${slot.kind}:${slot.id}`
}

/** The slot for a <select> value (see slotValue); anything else is empty. */
export function slotFromValue(value: string): Slot {
  const match = /^(catalog|entry):(.+)$/.exec(value)
  if (match === null) return null
  return match[1] === 'catalog' ? { kind: 'catalog', id: match[2] } : { kind: 'entry', id: match[2] }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const ENTRY_ID_PATTERN = /^p\d{1,9}$/

/** Valid entries from stored data: no duplicate ids or names (the first one wins). */
function sanitizeEntries(raw: unknown): HydroPlantEntry[] {
  if (!Array.isArray(raw)) return []
  const entries: HydroPlantEntry[] = []
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const item of raw) {
    if (!isRecord(item)) continue
    const { id, name, notes } = item
    if (typeof id !== 'string' || !ENTRY_ID_PATTERN.test(id) || ids.has(id)) continue
    if (typeof name !== 'string') continue
    const cleanName = normalizePlantName(name).slice(0, MAX_PLANT_NAME_LENGTH)
    if (cleanName === '' || names.has(nameKey(cleanName))) continue
    ids.add(id)
    names.add(nameKey(cleanName))
    entries.push({
      id,
      name: catalogPlantForName(cleanName)?.name ?? cleanName,
      notes: typeof notes === 'string' ? notes.slice(0, MAX_NOTE_LENGTH) : '',
    })
  }
  return entries
}

/**
 * One stored slot: a known catalog plant, or one of the user's plants that is still in the
 * list. `entrySlots` maps each entry id to the slot that stands for it (see
 * sanitizeHydroponics). Anything else is empty.
 */
function sanitizeSlot(raw: unknown, entrySlots: ReadonlyMap<string, Slot>): Slot {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null
  if (raw.kind === 'catalog' && CATALOG_BY_ID.has(raw.id)) return { kind: 'catalog', id: raw.id }
  if (raw.kind === 'entry') return entrySlots.get(raw.id) ?? null
  return null
}

/**
 * Hydroponics data from storage. Missing or invalid parts fall back to empty, each part on
 * its own, so one bad value doesn't discard the rest. Older saves have none. Units are
 * checked by sanitizeUnits, which also turns the older two-unit shape into a list.
 *
 * A slot holding one of the user's own plants whose name now matches a catalog plant (say a
 * custom "Peas" saved before Peas joined the catalog) becomes that catalog plant, so the
 * slot keeps its plant and gets the catalog's unit note.
 */
export function sanitizeHydroponics(raw: unknown): HydroponicsState {
  if (!isRecord(raw)) return defaultHydroponics()
  const plants = sanitizeEntries(raw.plants)
  const entrySlots = new Map<string, Slot>(
    plants.map((entry) => {
      const plant = entryCatalogPlant(entry)
      const slot: Slot =
        plant === undefined ? { kind: 'entry', id: entry.id } : { kind: 'catalog', id: plant.id }
      return [entry.id, slot]
    }),
  )
  const notes = typeof raw.notes === 'string' ? raw.notes.slice(0, MAX_NOTE_LENGTH) : ''
  const units = sanitizeUnits(raw.units, (slot) => sanitizeSlot(slot, entrySlots))
  return { units, plants, notes }
}

/**
 * The hydroponics notes that go in a notes backup: the general notes and the plant list,
 * with each plant's notes. Unit slots are left out (see buildNotesBackup).
 */
export type HydroNotes = { notes: string; plants: HydroPlantEntry[] }

/** The hydroponics notes part of the state. */
export function hydroNotesOf(state: HydroponicsState): HydroNotes {
  return { notes: state.notes, plants: state.plants }
}

function isBlank(text: string): boolean {
  return text.trim() === ''
}

/** Whether there are any hydroponics notes: general notes, or at least one plant. */
export function hasHydroNotes(hydro: HydroNotes): boolean {
  return !isBlank(hydro.notes) || hydro.plants.length > 0
}

/** The plant here with the same name as `name` (ignoring case and extra spaces). */
function entryNamed(plants: readonly HydroPlantEntry[], name: string): HydroPlantEntry | undefined {
  const key = nameKey(name)
  return plants.find((e) => nameKey(e.name) === key)
}

/**
 * Whether restoring `backup` (see restoreHydroNotes) would replace any text here: the
 * general notes, or a same-named plant's notes, where both sides have different, non-blank
 * text.
 */
export function hydroRestoreConflicts(current: HydroponicsState, backup: HydroNotes): boolean {
  const replaces = (here: string, there: string) => !isBlank(here) && !isBlank(there) && here !== there
  if (replaces(current.notes, backup.notes)) return true
  return backup.plants.some((plant) => {
    const here = entryNamed(current.plants, plant.name)
    return here !== undefined && replaces(here.notes, plant.notes)
  })
}

/**
 * Restores hydroponics notes from a backup, merging plants by name (ignoring case):
 * - the backup's general notes replace these, unless the backup's are blank;
 * - a plant in both keeps its id (so its unit slots stay) and takes the backup's notes,
 *   unless the backup's are blank;
 * - a plant only in the backup is added, with a new id;
 * - a plant only here is kept, notes and slots unchanged.
 * Unit slots are never changed. Blank backup text never erases text here.
 */
export function restoreHydroNotes(current: HydroponicsState, backup: HydroNotes): HydroponicsState {
  let state: HydroponicsState = isBlank(backup.notes) ? current : { ...current, notes: backup.notes }
  for (const plant of backup.plants) {
    const here = entryNamed(state.plants, plant.name)
    if (here !== undefined) {
      if (!isBlank(plant.notes)) state = setEntryNotes(state, here.id, plant.notes)
      continue
    }
    const added = addEntry(state, plant.name)
    if (!added.ok) continue
    state = setEntryNotes(added.state, added.entry.id, plant.notes)
  }
  return state
}
