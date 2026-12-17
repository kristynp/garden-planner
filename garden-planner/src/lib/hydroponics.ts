// The user's hydroponic units (what grows in each slot) and their Hydroponics notes: general
// notes plus a list of plants, each with its own notes. Pure functions only; the Hydroponics
// page and the storage module call these.

import {
  formatRange,
  HYDRO_PLANTS,
  HYDRO_UNIT_NAMES,
  HYDRO_UNITS,
  type HydroPlant,
  type HydroUnit,
} from './hydroPlants'
import { MAX_NOTE_LENGTH } from './notes'

/** Each unit is 6 levels high, with 6 slots per level. Level 1 is the bottom. */
export const LEVEL_COUNT = 6
export const SLOTS_PER_LEVEL = 6
export const SLOT_COUNT = LEVEL_COUNT * SLOTS_PER_LEVEL

/** The most characters in a plant name. Generous; it only guards against junk. */
export const MAX_PLANT_NAME_LENGTH = 60

/** What a slot holds: nothing, a catalog plant, or one of the user's own plants (by entry id). */
export type Slot = null | { kind: 'catalog'; id: string } | { kind: 'entry'; id: string }

/**
 * A plant in the Hydroponics notes' plant list. A name matching a catalog plant (ignoring
 * case) links it to the catalog (see entryCatalogPlant); any other name is the user's own plant.
 */
export type HydroPlantEntry = { id: string; name: string; notes: string }

export type HydroponicsState = {
  /** Each unit's slots, SLOT_COUNT long, indexed by slotIndex. */
  units: Record<HydroUnit, Slot[]>
  /** In the order added. */
  plants: HydroPlantEntry[]
  /** General notes about the user's hydroponics, as typed. */
  notes: string
}

/** A slot's place in a unit, both 1-based: level 1 is the bottom, slot 1 the left. */
export type SlotPosition = { level: number; slot: number }

export function emptyUnit(): Slot[] {
  return Array.from({ length: SLOT_COUNT }, () => null)
}

export function defaultHydroponics(): HydroponicsState {
  return { units: { low: emptyUnit(), high: emptyUnit() }, plants: [], notes: '' }
}

/** The index in a unit's slots of a level and slot (both 1-based). */
export function slotIndex(level: number, slot: number): number {
  return (level - 1) * SLOTS_PER_LEVEL + (slot - 1)
}

export function slotPosition(index: number): SlotPosition {
  return { level: Math.floor(index / SLOTS_PER_LEVEL) + 1, slot: (index % SLOTS_PER_LEVEL) + 1 }
}

/** Levels in the order they're shown, top to bottom: 6, 5, … 1. */
export function levelsTopDown(): number[] {
  return Array.from({ length: LEVEL_COUNT }, (_, i) => LEVEL_COUNT - i)
}

/** Slot numbers on a level, left to right: 1 … 6. */
export function slotNumbers(): number[] {
  return Array.from({ length: SLOTS_PER_LEVEL }, (_, i) => i + 1)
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

/** The guide line for a catalog plant: "Low nutrient unit · EC 0.8–1.2 · pH 5.5–6.5". */
export function catalogPlantSummary(plant: HydroPlant): string {
  return `${HYDRO_UNIT_NAMES[plant.unit]} · EC ${formatRange(plant.ec, 1)} · pH ${formatRange(plant.ph, 1)}`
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
    units: { low: clear(state.units.low), high: clear(state.units.high) },
    plants: state.plants.filter((e) => e.id !== entryId),
  }
}

/** How many slots, in both units, hold one of the user's own plants. */
export function slotsHoldingEntry(state: HydroponicsState, entryId: string): number {
  return HYDRO_UNITS.reduce(
    (count, unit) =>
      count + state.units[unit].filter((s) => s !== null && s.kind === 'entry' && s.id === entryId).length,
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
  unit: HydroUnit,
  index: number,
  slot: Slot,
): HydroponicsState {
  if (!Number.isInteger(index) || index < 0 || index >= SLOT_COUNT) return state
  const slots = [...state.units[unit]]
  slots[index] = slot
  return { ...state, units: { ...state.units, [unit]: slots } }
}

/** Empties every slot of one unit. The other unit, the plant list and notes are unchanged. */
export function clearUnit(state: HydroponicsState, unit: HydroUnit): HydroponicsState {
  return { ...state, units: { ...state.units, [unit]: emptyUnit() } }
}

function unitNameLower(unit: HydroUnit): string {
  return HYDRO_UNIT_NAMES[unit].toLocaleLowerCase('en')
}

/** "Clear all 12 planted slots in the low nutrient unit?" (singular for one slot). */
export function clearUnitQuestion(unit: HydroUnit, plantedSlots: number): string {
  const slots = plantedSlots === 1 ? 'the 1 planted slot' : `all ${plantedSlots} planted slots`
  return `Clear ${slots} in the ${unitNameLower(unit)}?`
}

/** "Cleared the low nutrient unit." */
export function clearedUnitMessage(unit: HydroUnit): string {
  return `Cleared the ${unitNameLower(unit)}.`
}

export function plantedCount(slots: readonly Slot[]): number {
  return slots.filter((s) => s !== null).length
}

/** "12 of 36 slots planted". */
export function plantedCountText(count: number): string {
  return `${count} of ${SLOT_COUNT} slots planted`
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

function formatPositions(positions: readonly SlotPosition[]): string {
  return positions.map((p) => `level ${p.level}, slot ${p.slot}`).join('; ')
}

/** A note about a plant outside its guide unit, keyed by the plant's catalog id. */
export type MismatchNote = { plantId: string; text: string }

function usualUnitText(plant: HydroPlant): string {
  return `is usually grown in the ${HYDRO_UNIT_NAMES[plant.unit].toLocaleLowerCase('en')}.`
}

/**
 * One note per catalog plant placed in the other unit than its guide unit, e.g.
 * "Tomato (level 2, slot 3) is usually grown in the high nutrient unit." A plant in several
 * slots gets one note listing them all, top level first. Notes are sorted by plant name.
 */
export function unitMismatchNotes(unit: HydroUnit, slots: readonly Slot[]): MismatchNote[] {
  const byPlant = new Map<string, { plant: HydroPlant; positions: SlotPosition[] }>()
  slots.forEach((slot, index) => {
    const plant = misplacedPlant(unit, slot)
    if (plant === undefined) return
    const group = byPlant.get(plant.id) ?? { plant, positions: [] }
    group.positions.push(slotPosition(index))
    byPlant.set(plant.id, group)
  })
  return [...byPlant.values()]
    .sort((a, b) => byName(a.plant, b.plant))
    .map(({ plant, positions }) => {
      const ordered = [...positions].sort((a, b) => b.level - a.level || a.slot - b.slot)
      return {
        plantId: plant.id,
        text: `${plant.name} (${formatPositions(ordered)}) ${usualUnitText(plant)}`,
      }
    })
}

/** The catalog plant in a slot, if it belongs in the other unit. */
function misplacedPlant(unit: HydroUnit, slot: Slot | undefined): HydroPlant | undefined {
  if (slot === null || slot === undefined || slot.kind !== 'catalog') return undefined
  const plant = hydroPlantById(slot.id)
  return plant !== undefined && plant.unit !== unit ? plant : undefined
}

/**
 * What to announce when slot `index` of a unit is set to `slot`: one short line, such as
 * "Tomato is usually grown in the high nutrient unit.", only when this puts a plant in the
 * other unit and no other slot of this unit already holds it. Otherwise undefined, so
 * moving plants around stays quiet.
 */
export function mismatchAnnouncement(
  unit: HydroUnit,
  slotsBefore: readonly Slot[],
  index: number,
  slot: Slot,
): string | undefined {
  const plant = misplacedPlant(unit, slot)
  if (plant === undefined) return undefined
  const alreadyThere = slotsBefore.some(
    (other, i) => i !== index && other !== null && other.kind === 'catalog' && other.id === plant.id,
  )
  return alreadyThere ? undefined : `${plant.name} ${usualUnitText(plant)}`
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

/** A unit's stored slots, always SLOT_COUNT long; missing or bad slots are empty. */
function sanitizeUnit(raw: unknown, entrySlots: ReadonlyMap<string, Slot>): Slot[] {
  if (!Array.isArray(raw)) return emptyUnit()
  return Array.from({ length: SLOT_COUNT }, (_, i) => sanitizeSlot(raw[i], entrySlots))
}

/**
 * Hydroponics data from storage. Missing or invalid parts fall back to empty, each part on
 * its own, so one bad value doesn't discard the rest. Older saves have none.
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
  const units = isRecord(raw.units) ? raw.units : {}
  const notes = typeof raw.notes === 'string' ? raw.notes.slice(0, MAX_NOTE_LENGTH) : ''
  const state: HydroponicsState = {
    units: { low: emptyUnit(), high: emptyUnit() },
    plants,
    notes,
  }
  for (const unit of HYDRO_UNITS) state.units[unit] = sanitizeUnit(units[unit], entrySlots)
  return state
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
