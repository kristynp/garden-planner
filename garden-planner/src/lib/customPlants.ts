// The user's own plants: plants that aren't in the built-in catalog, with timings the user
// enters as week ranges from a frost date, like the built-in ones (see lib/plants). Pure
// functions only: checking the add/edit form, sanitizing stored data, making ids, and
// adding, editing and deleting a plant in the app state. Fall crops (Plant.fallCrop) and
// custom hardening-off days aren't offered for these plants.

import type { PlantCatalog } from './catalog'
import { removePlantNotes } from './notes'
import { PLANTS, type FeedingLevel, type Plant, type WeekRange } from './plants'
import type { AppState } from './storage'
import { isTaskForPlant } from './tasks'

/** Every custom plant id starts with this, and no built-in id does (a test checks). */
export const CUSTOM_PLANT_ID_PREFIX = 'custom-'
export const MAX_CUSTOM_PLANT_NAME_LENGTH = 60
export const MAX_CUSTOM_PLANT_NOTES_LENGTH = 1000
/** Generous: it only guards against junk in stored data. */
export const MAX_CUSTOM_PLANTS = 500
/** Week bounds for a timing, either side of the frost date (half a year). */
export const MIN_TIMING_WEEK = -26
export const MAX_TIMING_WEEK = 26

const MAX_ID_LENGTH = 60
const ID_PATTERN = /^custom-[a-z0-9]+(-[a-z0-9]+)*$/

export const FEEDING_LEVELS: readonly FeedingLevel[] = ['heavy', 'moderate', 'light']

export const FEEDING_LABELS: Record<FeedingLevel, string> = {
  heavy: 'Heavy',
  moderate: 'Moderate',
  light: 'Light',
}

/** The timings a custom plant can have, in form order. */
export const TIMINGS = ['startIndoors', 'transplant', 'directSow', 'fallPlant'] as const
export type Timing = (typeof TIMINGS)[number]

export const TIMING_LABELS: Record<Timing, string> = {
  startIndoors: 'Start indoors',
  transplant: 'Transplant',
  directSow: 'Direct sow',
  fallPlant: 'Plant in fall',
}

/** Which frost date each timing counts from. */
export const TIMING_FROST: Record<Timing, 'spring' | 'fall'> = {
  startIndoors: 'spring',
  transplant: 'spring',
  directSow: 'spring',
  fallPlant: 'fall',
}

/** What a custom plant holds besides its id. */
export type CustomPlantSettings = Pick<Plant, 'name' | 'feeding' | 'notes'> &
  Partial<Record<Timing, WeekRange>>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFeedingLevel(value: unknown): value is FeedingLevel {
  return FEEDING_LEVELS.some((level) => level === value)
}

/** Trims a typed name, collapses runs of spaces and cuts it to the maximum length. */
export function normalizePlantName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_CUSTOM_PLANT_NAME_LENGTH).trim()
}

/** A plant name for matching: normalized and lowercased. */
export function nameKey(name: string): string {
  return normalizePlantName(name).toLocaleLowerCase('en')
}

export function isWeek(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_TIMING_WEEK &&
    value <= MAX_TIMING_WEEK
  )
}

function isSpringTiming(timing: Timing): boolean {
  return TIMING_FROST[timing] === 'spring'
}

/**
 * Problems with how a plant's timings fit together, keyed by the timing (or 'timings' for
 * the whole group), mirroring the built-in catalog's rules (see plants.test): at least one
 * timing; seeds started indoors need a transplant that starts after starting indoors ends;
 * and a fall planting stands alone, so a plant's Spring and Fall checkboxes never share a
 * list (see lib/plantSelection). Each range itself must already be valid.
 */
export function timingProblems(timings: Partial<Record<Timing, WeekRange>>): CustomPlantErrors {
  const errors: CustomPlantErrors = {}
  const { startIndoors, transplant, fallPlant } = timings
  if (TIMINGS.every((t) => timings[t] === undefined)) {
    errors.timings = 'Fill in at least one timing.'
    return errors
  }
  if (startIndoors !== undefined) {
    if (transplant === undefined) {
      errors.transplant = 'Add Transplant weeks: seeds started indoors need a time to go outside.'
    } else if (startIndoors.to >= transplant.from) {
      errors.transplant = 'Transplant has to start after the last Start indoors week.'
    }
  }
  if (fallPlant !== undefined && TIMINGS.some((t) => isSpringTiming(t) && timings[t] !== undefined)) {
    errors.fallPlant =
      'Plant in fall can’t be combined with spring timings. Clear it, or clear the spring timings.'
  }
  return errors
}

export function sanitizeRange(value: unknown): WeekRange | undefined {
  if (!isRecord(value) || !isWeek(value.from) || !isWeek(value.to)) return undefined
  return value.from <= value.to ? { from: value.from, to: value.to } : undefined
}

/** One stored custom plant, checked; undefined if anything about it is wrong. */
function sanitizeCustomPlant(raw: unknown): Plant | undefined {
  if (!isRecord(raw)) return undefined
  const { id, name, feeding, notes } = raw
  if (typeof id !== 'string' || id.length > MAX_ID_LENGTH || !ID_PATTERN.test(id)) return undefined
  if (typeof name !== 'string') return undefined
  const cleanName = normalizePlantName(name)
  if (cleanName === '' || !isFeedingLevel(feeding)) return undefined
  const plant: Plant = { id, name: cleanName, feeding }
  for (const timing of TIMINGS) {
    if (raw[timing] === undefined) continue
    const range = sanitizeRange(raw[timing])
    if (range === undefined) return undefined
    plant[timing] = range
  }
  if (Object.keys(timingProblems(plant)).length > 0) return undefined
  if (typeof notes === 'string') {
    const cleanNotes = notes.trim().slice(0, MAX_CUSTOM_PLANT_NOTES_LENGTH)
    if (cleanNotes !== '') plant.notes = cleanNotes
  }
  return plant
}

/** `name`, or with " (2)", " (3)", … added (cut to fit the length cap) if its key is taken. */
export function uniqueName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(nameKey(name))) return name
  for (let n = 2; ; n += 1) {
    const suffix = ` (${n})`
    const candidate = `${name.slice(0, MAX_CUSTOM_PLANT_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`
    if (!taken.has(nameKey(candidate))) return candidate
  }
}

/**
 * The plants, renamed where needed so no two plants share a name (ignoring case and extra
 * spaces) with each other or a built-in plant: a later clash gets " (2)", " (3)", … So each
 * checkbox name ("Spring Tomatillo") stays unique even when stored or restored data has
 * clashes the form would have refused. Earlier plants keep their names.
 */
export function withUniqueNames(plants: readonly Plant[]): Plant[] {
  const taken = new Set(PLANTS.map((p) => nameKey(p.name)))
  return plants.map((plant) => {
    const name = uniqueName(plant.name, taken)
    taken.add(nameKey(name))
    return name === plant.name ? plant : { ...plant, name }
  })
}

/**
 * The user's own plants from stored (or backed-up) data. Bad entries are dropped and the
 * rest kept; a repeated id keeps the first; clashing names are made unique (see
 * withUniqueNames). Only known fields are copied, so a fall crop or hardening-off days in
 * hand-edited data are ignored. Never throws.
 */
export function sanitizeCustomPlants(raw: unknown): Plant[] {
  if (!Array.isArray(raw)) return []
  const plants: Plant[] = []
  const ids = new Set<string>()
  for (const item of raw) {
    if (plants.length >= MAX_CUSTOM_PLANTS) break
    const plant = sanitizeCustomPlant(item)
    if (plant === undefined || ids.has(plant.id)) continue
    ids.add(plant.id)
    plants.push(plant)
  }
  return withUniqueNames(plants)
}

/** Whether two custom plants hold the same things (ids aside). */
export function sameCustomPlant(a: CustomPlantSettings, b: CustomPlantSettings): boolean {
  const sameRange = (x?: WeekRange, y?: WeekRange) => x?.from === y?.from && x?.to === y?.to
  return (
    a.name === b.name &&
    a.feeding === b.feeding &&
    (a.notes ?? '') === (b.notes ?? '') &&
    TIMINGS.every((t) => sameRange(a[t], b[t]))
  )
}

/** The id part made from a name: "Cherry tomato (Sungold)" gives "cherry-tomato-sungold". */
export function slug(name: string): string {
  const ascii = name.normalize('NFKD').replace(/[̀-ͯ]/g, '')
  const text = ascii
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return text === '' ? 'plant' : text
}

/**
 * A new id for a custom plant named `name`: "custom-" plus the name in lowercase letters,
 * digits and dashes, with "-2", "-3", … added if taken. Built from the name, not a counter,
 * so the same plant added on two devices merges as one when a backup is restored. Never
 * clashes with a built-in id (they don't start with "custom-") or an id in `taken`.
 */
export function newCustomPlantId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  for (const plant of PLANTS) used.add(plant.id)
  const base = `${CUSTOM_PLANT_ID_PREFIX}${slug(name)}`
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

// The add and edit form

export type WeekFields = { from: string; to: string }

/** The form's fields as typed. */
export type CustomPlantFields = {
  name: string
  feeding: FeedingLevel
  notes: string
} & Record<Timing, WeekFields>

/** Errors by field: the name, a timing (both of its week fields), or the timings as a whole. */
export type CustomPlantErrors = Partial<Record<'name' | Timing | 'timings', string>>

export type CustomPlantResult =
  | { ok: true; settings: CustomPlantSettings }
  | { ok: false; errors: CustomPlantErrors }

const EMPTY_WEEKS: WeekFields = { from: '', to: '' }

/** A blank form: moderate feeding, no timings. */
export function emptyCustomPlantFields(): CustomPlantFields {
  return {
    name: '',
    feeding: 'moderate',
    notes: '',
    startIndoors: EMPTY_WEEKS,
    transplant: EMPTY_WEEKS,
    directSow: EMPTY_WEEKS,
    fallPlant: EMPTY_WEEKS,
  }
}

/** The form's fields for an existing plant, for editing. */
export function customPlantFieldsOf(plant: Plant): CustomPlantFields {
  const fields = { ...emptyCustomPlantFields(), name: plant.name, feeding: plant.feeding }
  fields.notes = plant.notes ?? ''
  for (const timing of TIMINGS) {
    const range = plant[timing]
    if (range !== undefined) fields[timing] = { from: String(range.from), to: String(range.to) }
  }
  return fields
}

export const EMPTY_PLANT_NAME_ERROR = 'Enter a name for the plant.'

export function duplicatePlantNameError(name: string): string {
  return `There’s already a plant named ${name}.`
}

/** A typed week number: whole, optionally signed (a typographic minus counts too). */
export function parseWeek(text: string): number | undefined {
  const trimmed = text.trim().replace('−', '-')
  if (!/^[-+]?\d{1,3}$/.test(trimmed)) return undefined
  const value = Number(trimmed)
  // Number('-0') is -0; store it as 0.
  return value === 0 ? 0 : value
}

/** A timing's two week fields: none (both blank), a range, or an error. */
function checkWeeks(
  timing: Timing,
  weeks: WeekFields,
): { range?: WeekRange; error?: string } {
  const label = TIMING_LABELS[timing]
  const fromText = weeks.from.trim()
  const toText = weeks.to.trim()
  if (fromText === '' && toText === '') return {}
  if (fromText === '' || toText === '') {
    return { error: `${label}: enter both weeks, or leave both empty.` }
  }
  const from = parseWeek(fromText)
  const to = parseWeek(toText)
  if (from === undefined || to === undefined || !isWeek(from) || !isWeek(to)) {
    return {
      error: `${label}: enter whole numbers of weeks from ${MIN_TIMING_WEEK} to ${MAX_TIMING_WEEK}.`,
    }
  }
  if (from > to) return { error: `${label}: the earliest week has to be on or before the latest.` }
  return { range: { from, to } }
}

/**
 * Checks the add/edit form. The name is required and must differ (ignoring case and extra
 * spaces) from every other plant in the catalog, built-in or custom, so each checkbox's
 * name ("Spring Tomatillo") stays unique; `editingId` is the plant being edited, which may
 * keep its own name. Each timing is optional: both weeks or neither. Then the timings must
 * fit together (see timingProblems). Notes are optional.
 */
export function checkCustomPlantFields(
  fields: CustomPlantFields,
  catalog: PlantCatalog,
  editingId?: string,
): CustomPlantResult {
  const errors: CustomPlantErrors = {}
  const name = normalizePlantName(fields.name)
  if (name === '') {
    errors.name = EMPTY_PLANT_NAME_ERROR
  } else {
    const other = catalog.plants.find((p) => p.id !== editingId && nameKey(p.name) === nameKey(name))
    if (other !== undefined) errors.name = duplicatePlantNameError(other.name)
  }
  const timings: Partial<Record<Timing, WeekRange>> = {}
  for (const timing of TIMINGS) {
    const { range, error } = checkWeeks(timing, fields[timing])
    if (error !== undefined) errors[timing] = error
    if (range !== undefined) timings[timing] = range
  }
  // How the timings fit together is only checked once each one on its own is fine.
  if (!TIMINGS.some((t) => errors[t] !== undefined)) Object.assign(errors, timingProblems(timings))
  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const feeding = isFeedingLevel(fields.feeding) ? fields.feeding : 'moderate'
  const settings: CustomPlantSettings = { name, feeding, ...timings }
  const notes = fields.notes.trim().slice(0, MAX_CUSTOM_PLANT_NOTES_LENGTH)
  if (notes !== '') settings.notes = notes
  return { ok: true, settings }
}

// Changing the app state

/** A plant from checked settings, with only the fields that are set. */
function plantFrom(id: string, settings: CustomPlantSettings): Plant {
  const plant: Plant = { id, name: settings.name, feeding: settings.feeding }
  for (const timing of TIMINGS) {
    const range = settings[timing]
    if (range !== undefined) plant[timing] = { from: range.from, to: range.to }
  }
  if (settings.notes !== undefined) plant.notes = settings.notes
  return plant
}

/** Adds a custom plant (settings already checked), not chosen for any season yet. */
export function addCustomPlant<T extends Pick<AppState, 'customPlants'>>(
  state: T,
  settings: CustomPlantSettings,
): { state: T; id: string } {
  const id = newCustomPlantId(
    settings.name,
    state.customPlants.map((p) => p.id),
  )
  return { state: { ...state, customPlants: [...state.customPlants, plantFrom(id, settings)] }, id }
}

/** Replaces a custom plant's settings, keeping its id, so choices, done tasks and notes stay. */
export function editCustomPlant<T extends Pick<AppState, 'customPlants'>>(
  state: T,
  id: string,
  settings: CustomPlantSettings,
): T {
  return {
    ...state,
    customPlants: state.customPlants.map((p) => (p.id === id ? plantFrom(id, settings) : p)),
  }
}

/** Deletes a custom plant, and with it its Spring/Fall choices, its done tasks and its notes. */
export function deleteCustomPlant<
  T extends Pick<AppState, 'customPlants' | 'selectedPlantIds' | 'fallCropPlantIds' | 'done' | 'notes'>,
>(state: T, id: string): T {
  return {
    ...state,
    customPlants: state.customPlants.filter((p) => p.id !== id),
    selectedPlantIds: state.selectedPlantIds.filter((p) => p !== id),
    fallCropPlantIds: state.fallCropPlantIds.filter((p) => p !== id),
    done: state.done.filter((key) => !isTaskForPlant(key, id)),
    notes: removePlantNotes(state.notes, id),
  }
}

/** The question asked before deleting a custom plant. */
export function deletePlantQuestion(name: string): string {
  return `Delete ${name}? This also removes it from your plan, along with its done tasks and its notes from every year.`
}
