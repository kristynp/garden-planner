// The user's hydroponic units: each has a name, a nutrient strength, a size (levels and
// slots per level) and what grows in each slot. Pure functions only; the Hydroponics page
// and lib/hydroponics call these.

import { HYDRO_PLANTS, type HydroPlant } from './hydroPlants'

/** What a slot holds: nothing, a catalog plant, or one of the user's own plants (by entry id). */
export type Slot = null | { kind: 'catalog'; id: string } | { kind: 'entry'; id: string }

/**
 * The nutrient strength a unit runs at. Low and high match the nutrient guide's groups, so
 * a catalog plant from the other group gets a note; "any" (mixed or not sure) gets none.
 */
export type UnitNutrient = 'low' | 'high' | 'any'

export const UNIT_NUTRIENTS: readonly UnitNutrient[] = ['low', 'high', 'any']

/** The nutrient choices as shown in the unit form. */
export const UNIT_NUTRIENT_LABELS: Record<UnitNutrient, string> = {
  low: 'Low',
  high: 'High',
  any: 'Mixed or not sure',
}

export type GrowUnit = {
  /** "u1", "u2", …; never reused while the unit exists. */
  id: string
  name: string
  nutrient: UnitNutrient
  levels: number
  slotsPerLevel: number
  /** levels × slotsPerLevel long, indexed by slotIndex. */
  slots: Slot[]
}

/** A unit's size, by level and slot. Level 1 is the bottom. */
export type UnitSize = Pick<GrowUnit, 'levels' | 'slotsPerLevel'>

export const MIN_LEVELS = 1
export const MAX_LEVELS = 12
export const MIN_SLOTS_PER_LEVEL = 1
export const MAX_SLOTS_PER_LEVEL = 12
export const MAX_UNIT_NAME_LENGTH = 40

/**
 * Units with up to this many slots per level are shown one line per level on wide screens,
 * under a row of column labels. Wider units wrap, with a label on each slot, at every width.
 */
export const MAX_COLUMN_SLOTS = 6

/** A slot's place in a unit, both 1-based: level 1 is the bottom, slot 1 the left. */
export type SlotPosition = { level: number; slot: number }

export function slotCount(size: UnitSize): number {
  return size.levels * size.slotsPerLevel
}

export function emptySlots(size: UnitSize): Slot[] {
  return Array.from({ length: slotCount(size) }, () => null)
}

/** The index in a unit's slots of a level and slot (both 1-based). */
export function slotIndex(size: UnitSize, level: number, slot: number): number {
  return (level - 1) * size.slotsPerLevel + (slot - 1)
}

export function slotPosition(size: UnitSize, index: number): SlotPosition {
  return {
    level: Math.floor(index / size.slotsPerLevel) + 1,
    slot: (index % size.slotsPerLevel) + 1,
  }
}

/** Levels in the order they're shown, top to bottom: e.g. 6, 5, … 1. */
export function levelsTopDown(size: UnitSize): number[] {
  return Array.from({ length: size.levels }, (_, i) => size.levels - i)
}

/** Slot numbers on a level, left to right: 1 … slotsPerLevel. */
export function slotNumbers(size: UnitSize): number[] {
  return Array.from({ length: size.slotsPerLevel }, (_, i) => i + 1)
}

/** The id of a unit's disclosure button, so focus can be moved to it. */
export function unitToggleId(unitId: string): string {
  return `hydro-unit-${unitId}-toggle`
}

/** Whether a unit is laid out under one row of column labels on wide screens. */
export function usesColumnLabels(size: UnitSize): boolean {
  return size.slotsPerLevel <= MAX_COLUMN_SLOTS
}

export function plantedCount(slots: readonly Slot[]): number {
  return slots.filter((s) => s !== null).length
}

/** "12 of 36 slots planted". */
export function plantedCountText(unit: GrowUnit): string {
  return `${plantedCount(unit.slots)} of ${slotCount(unit)} slots planted`
}

/** "Clear all 12 planted slots in Low nutrient unit?" (singular for one slot). */
export function clearUnitQuestion(unit: GrowUnit): string {
  const planted = plantedCount(unit.slots)
  const slots = planted === 1 ? 'the 1 planted slot' : `all ${planted} planted slots`
  return `Clear ${slots} in ${unit.name}?`
}

/** "Cleared Low nutrient unit." */
export function clearedUnitMessage(name: string): string {
  return `Cleared ${name}.`
}

/** "Remove Kitchen tower? Its 3 planted slots will be emptied." (no second part if none). */
export function removeUnitQuestion(unit: GrowUnit): string {
  const planted = plantedCount(unit.slots)
  if (planted === 0) return `Remove ${unit.name}?`
  const its = planted === 1 ? 'Its 1 planted slot' : `Its ${planted} planted slots`
  return `Remove ${unit.name}? ${its} will be lost.`
}

/** "3 planted slots are outside the new size and will be emptied. Save anyway?" */
export function droppedSlotsQuestion(dropped: number): string {
  const slots = dropped === 1 ? '1 planted slot is' : `${dropped} planted slots are`
  return `${slots} outside the new size and will be emptied. Save anyway?`
}

// Names

/** Trims a typed unit name, collapses runs of spaces and cuts it to the maximum length. */
export function normalizeUnitName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_UNIT_NAME_LENGTH).trim()
}

/** A unit name for matching: normalized and lowercased. */
export function unitNameKey(name: string): string {
  return normalizeUnitName(name).toLocaleLowerCase('en')
}

/** A new id not used by any unit: "u1", "u2", … one more than the highest. */
export function nextUnitId(units: readonly GrowUnit[]): string {
  let max = 0
  for (const { id } of units) {
    const match = /^u(\d+)$/.exec(id)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `u${max + 1}`
}

// The add and edit form

/** The unit form's fields as typed. */
export type UnitFields = {
  name: string
  nutrient: UnitNutrient
  levels: string
  slotsPerLevel: string
}

/** A unit's settings, checked. */
export type UnitSettings = Pick<GrowUnit, 'name' | 'nutrient' | 'levels' | 'slotsPerLevel'>

export type UnitFieldErrors = { name?: string; levels?: string; slotsPerLevel?: string }

export const EMPTY_UNIT_NAME_ERROR = 'Enter a name for the unit.'
export const LEVELS_ERROR = `Enter a number of levels from ${MIN_LEVELS} to ${MAX_LEVELS}.`
export const SLOTS_PER_LEVEL_ERROR = `Enter a number of slots per level from ${MIN_SLOTS_PER_LEVEL} to ${MAX_SLOTS_PER_LEVEL}.`

export function duplicateUnitNameError(name: string): string {
  return `You already have a unit named ${name}.`
}

/** The fields for an existing unit, for the edit form. */
export function unitFieldsOf(unit: GrowUnit): UnitFields {
  return {
    name: unit.name,
    nutrient: unit.nutrient,
    levels: String(unit.levels),
    slotsPerLevel: String(unit.slotsPerLevel),
  }
}

/** A whole number typed in a field, within limits; undefined for anything else. */
function wholeNumberIn(text: string, min: number, max: number): number | undefined {
  const trimmed = text.trim()
  if (!/^\d{1,3}$/.test(trimmed)) return undefined
  const value = Number(trimmed)
  return value >= min && value <= max ? value : undefined
}

export type UnitFieldsResult =
  | { ok: true; settings: UnitSettings }
  | { ok: false; errors: UnitFieldErrors }

/**
 * Checks the unit form. The name is required and must differ (ignoring case and extra
 * spaces) from every other unit's name; `editingId` is the unit being edited, which may
 * keep its own name. Levels and slots per level are whole numbers within the limits.
 */
export function checkUnitFields(
  units: readonly GrowUnit[],
  fields: UnitFields,
  editingId?: string,
): UnitFieldsResult {
  const errors: UnitFieldErrors = {}
  const name = normalizeUnitName(fields.name)
  if (name === '') {
    errors.name = EMPTY_UNIT_NAME_ERROR
  } else {
    const other = units.find((u) => u.id !== editingId && unitNameKey(u.name) === unitNameKey(name))
    if (other !== undefined) errors.name = duplicateUnitNameError(other.name)
  }
  const levels = wholeNumberIn(fields.levels, MIN_LEVELS, MAX_LEVELS)
  if (levels === undefined) errors.levels = LEVELS_ERROR
  const slotsPerLevel = wholeNumberIn(fields.slotsPerLevel, MIN_SLOTS_PER_LEVEL, MAX_SLOTS_PER_LEVEL)
  if (slotsPerLevel === undefined) errors.slotsPerLevel = SLOTS_PER_LEVEL_ERROR
  if (levels === undefined || slotsPerLevel === undefined || errors.name !== undefined) {
    return { ok: false, errors }
  }
  const nutrient = UNIT_NUTRIENTS.includes(fields.nutrient) ? fields.nutrient : 'any'
  return { ok: true, settings: { name, nutrient, levels, slotsPerLevel } }
}

// Changing the list of units

/** Adds an empty unit at the end. */
export function addUnit(
  units: readonly GrowUnit[],
  settings: UnitSettings,
): { units: GrowUnit[]; unit: GrowUnit } {
  const unit: GrowUnit = { id: nextUnitId(units), ...settings, slots: emptySlots(settings) }
  return { units: [...units, unit], unit }
}

/**
 * A unit's slots at a new size. Each slot keeps its level and slot number; slots outside
 * the new size are dropped (`dropped` counts the planted ones) and new slots are empty.
 */
export function resizeSlots(
  unit: UnitSize & { slots: readonly Slot[] },
  size: UnitSize,
): { slots: Slot[]; dropped: number } {
  const slots = emptySlots(size)
  let dropped = 0
  unit.slots.forEach((slot, index) => {
    if (slot === null) return
    const { level, slot: number } = slotPosition(unit, index)
    if (level > size.levels || number > size.slotsPerLevel) dropped += 1
    else slots[slotIndex(size, level, number)] = slot
  })
  return { slots, dropped }
}

/** How many planted slots a unit would lose at a new size. */
export function droppedByResize(unit: GrowUnit, size: UnitSize): number {
  return resizeSlots(unit, size).dropped
}

/** Changes a unit's settings, resizing its slots (see resizeSlots). Unknown ids change nothing. */
export function editUnit(
  units: readonly GrowUnit[],
  id: string,
  settings: UnitSettings,
): GrowUnit[] {
  return units.map((unit) =>
    unit.id === id ? { ...unit, ...settings, slots: resizeSlots(unit, settings).slots } : unit,
  )
}

export function removeUnit(units: readonly GrowUnit[], id: string): GrowUnit[] {
  return units.filter((unit) => unit.id !== id)
}

/** Puts a plant in (or empties) one slot of a unit. An index out of range changes nothing. */
export function setUnitSlot(
  units: readonly GrowUnit[],
  id: string,
  index: number,
  slot: Slot,
): GrowUnit[] {
  return units.map((unit) => {
    if (unit.id !== id || !Number.isInteger(index) || index < 0 || index >= unit.slots.length) {
      return unit
    }
    const slots = [...unit.slots]
    slots[index] = slot
    return { ...unit, slots }
  })
}

/** Empties every slot of one unit. */
export function clearUnitSlots(units: readonly GrowUnit[], id: string): GrowUnit[] {
  return units.map((unit) => (unit.id === id ? { ...unit, slots: emptySlots(unit) } : unit))
}

// Notes for plants outside their guide group

const CATALOG_BY_ID: ReadonlyMap<string, HydroPlant> = new Map(HYDRO_PLANTS.map((p) => [p.id, p]))

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })

/** A note about a plant outside its guide group, keyed by the plant's catalog id. */
export type MismatchNote = { plantId: string; text: string }

function usualUnitText(plant: HydroPlant): string {
  return `is usually grown in a ${plant.unit} nutrient unit.`
}

function formatPositions(positions: readonly SlotPosition[]): string {
  return positions.map((p) => `level ${p.level}, slot ${p.slot}`).join('; ')
}

/** The catalog plant in a slot, if the unit runs at the other nutrient strength. */
function misplacedPlant(nutrient: UnitNutrient, slot: Slot | undefined): HydroPlant | undefined {
  if (nutrient === 'any' || slot === null || slot === undefined || slot.kind !== 'catalog') {
    return undefined
  }
  const plant = CATALOG_BY_ID.get(slot.id)
  return plant !== undefined && plant.unit !== nutrient ? plant : undefined
}

/**
 * One note per catalog plant in a low or high unit whose guide group is the other one, e.g.
 * "Tomato (level 2, slot 3) is usually grown in a high nutrient unit." A plant in several
 * slots gets one note listing them all, top level first. Notes are sorted by plant name. A
 * unit set to "Mixed or not sure" gets none.
 */
export function unitMismatchNotes(unit: GrowUnit): MismatchNote[] {
  const byPlant = new Map<string, { plant: HydroPlant; positions: SlotPosition[] }>()
  unit.slots.forEach((slot, index) => {
    const plant = misplacedPlant(unit.nutrient, slot)
    if (plant === undefined) return
    const group = byPlant.get(plant.id) ?? { plant, positions: [] }
    group.positions.push(slotPosition(unit, index))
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

/**
 * What to announce when slot `index` of a unit is set to `slot`: one short line, such as
 * "Tomato is usually grown in a high nutrient unit.", only when this puts a plant in a unit
 * of the other nutrient strength and no other slot of this unit already holds it.
 * Otherwise undefined, so moving plants around stays quiet.
 */
export function mismatchAnnouncement(unit: GrowUnit, index: number, slot: Slot): string | undefined {
  const plant = misplacedPlant(unit.nutrient, slot)
  if (plant === undefined) return undefined
  const alreadyThere = unit.slots.some(
    (other, i) => i !== index && other !== null && other.kind === 'catalog' && other.id === plant.id,
  )
  return alreadyThere ? undefined : `${plant.name} ${usualUnitText(plant)}`
}

// Stored data

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Turns one stored slot into a valid slot (see sanitizeUnits). */
export type SlotSanitizer = (raw: unknown) => Slot

/** The layout every unit had before units could be set up: 6 levels of 6 slots. */
const OLD_UNIT_SIZE: UnitSize = { levels: 6, slotsPerLevel: 6 }

/** The two units of older saves, stored as { low: Slot[36], high: Slot[36] }. */
const OLD_UNITS: readonly { key: 'low' | 'high'; name: string }[] = [
  { key: 'low', name: 'Low nutrient unit' },
  { key: 'high', name: 'High nutrient unit' },
]

/** Stored slots at a size: cut or padded with empty slots, each one checked. */
function sanitizeSlots(raw: unknown, size: UnitSize, sanitizeSlot: SlotSanitizer): Slot[] {
  const list = Array.isArray(raw) ? raw : []
  return Array.from({ length: slotCount(size) }, (_, i) => sanitizeSlot(list[i]))
}

/** A stored size: a whole number within limits (rounded and clamped); undefined if not a number. */
function sanitizeSize(raw: unknown, min: number, max: number): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined
  return Math.min(max, Math.max(min, Math.round(raw)))
}

const UNIT_ID_PATTERN = /^u\d{1,9}$/

/**
 * Units from storage.
 * - Older saves stored { low, high }: they become "Low nutrient unit" (low) and "High
 *   nutrient unit" (high), 6 levels of 6 slots, every slot kept, so nothing changes for
 *   the user.
 * - A list is checked unit by unit: a unit without a valid, unused id, a name, or numeric
 *   levels and slots per level is dropped; a duplicate name (ignoring case) is dropped (the
 *   first wins); sizes are clamped to the limits; an unknown nutrient becomes "any"; slots
 *   are cut or padded to the size.
 * - Anything else is no units.
 */
export function sanitizeUnits(raw: unknown, sanitizeSlot: SlotSanitizer): GrowUnit[] {
  if (isRecord(raw)) {
    return OLD_UNITS.map(({ key, name }, i) => ({
      id: `u${i + 1}`,
      name,
      nutrient: key,
      ...OLD_UNIT_SIZE,
      slots: sanitizeSlots(raw[key], OLD_UNIT_SIZE, sanitizeSlot),
    }))
  }
  if (!Array.isArray(raw)) return []
  const units: GrowUnit[] = []
  const ids = new Set<string>()
  const names = new Set<string>()
  for (const item of raw) {
    if (!isRecord(item)) continue
    const { id, name, nutrient } = item
    if (typeof id !== 'string' || !UNIT_ID_PATTERN.test(id) || ids.has(id)) continue
    if (typeof name !== 'string') continue
    const cleanName = normalizeUnitName(name)
    if (cleanName === '' || names.has(unitNameKey(cleanName))) continue
    const levels = sanitizeSize(item.levels, MIN_LEVELS, MAX_LEVELS)
    const slotsPerLevel = sanitizeSize(item.slotsPerLevel, MIN_SLOTS_PER_LEVEL, MAX_SLOTS_PER_LEVEL)
    if (levels === undefined || slotsPerLevel === undefined) continue
    ids.add(id)
    names.add(unitNameKey(cleanName))
    const size = { levels, slotsPerLevel }
    units.push({
      id,
      name: cleanName,
      nutrient: UNIT_NUTRIENTS.find((n) => n === nutrient) ?? 'any',
      ...size,
      slots: sanitizeSlots(item.slots, size, sanitizeSlot),
    })
  }
  return units
}
