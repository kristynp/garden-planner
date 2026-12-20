// Merging a backup (see lib/backup) into the current data. Pure functions only.
//
// - Lists (plants chosen for spring and fall, perennials, done tasks) are joined.
// - A setting (frost dates, fertilizing) only one side has is kept; two different values
//   are a conflict.
// - Notes (each year's general notes, each plant's notes, the hydroponics general notes and
//   each hydroponic plant's notes): blank on one side takes the other side's text; two
//   different texts are a conflict.
// - The user's own plants are matched by id; plants only in the backup are added (renamed
//   with " (2)" if the name is taken here), and a plant with the same id but a different
//   name, feeding, timings or notes is a conflict.
// - The user's own perennials work the same way: matched by id, added (renamed with " (2)"
//   if the name is taken) or, with the same id but different content, a conflict.
// - Hydroponic plants are matched by name; plants only in the backup are added.
// - Hydroponic units are matched by name; units only in the backup are added, and a unit
//   with the same name but a different size, nutrient strength or plants is a conflict.
// - The view and Show completed stay as they are here.
//
// One choice settles every conflict: keep mine, or use the backup's. Everything that isn't
// a conflict is merged either way.

import type { BackupData } from './backup'
import { buildCatalog, findPerennial, type PlantCatalog } from './catalog'
import { sameCare, sameCustomPerennial, withUniquePerennialNames } from './customPerennials'
import { sameCustomPlant, TIMINGS, withUniqueNames } from './customPlants'
import type { IsoDate } from './dates'
import { defaultFertilizeSettings, type FertilizeSettings } from './fertilize'
import { formatMonthDayYear } from './format'
import { addEntry, entryNamed, setEntryNotes, slotValue, type HydroponicsState } from './hydroponics'
import { nextUnitId, unitNameKey, type GrowUnit, type Slot } from './hydroUnits'
import { pruneNotes, type Notes, type PlantNote, type YearNotes } from './notes'
import type { Perennial } from './perennials'
import type { Plant } from './plants'
import type { AppState, StoredSettings } from './storage'

/** How conflicts are settled. */
export type MergeChoice = 'mine' | 'backup'

/** Something both sides have, with different values. `key` identifies it; `text` describes it. */
export type MergeConflict = { key: string; text: string }

/** What a merge changed here, for the summary (see restoreSummary). */
export type MergeChanges = {
  /** Garden plants newly chosen, for spring or fall. */
  plants: number
  /** Perennials newly added to the garden. */
  perennials: number
  doneTasks: number
  /** Settings taken from the backup, e.g. "last spring frost". */
  settings: string[]
  /** Years whose notes changed, oldest first. */
  noteYears: string[]
  /** Whether the hydroponics general notes or an existing plant's notes changed. */
  hydroNotes: boolean
  hydroPlants: number
  unitsAdded: number
  unitsReplaced: number
  /** The user's own plants added from the backup, and ones replaced by the backup's. */
  customPlantsAdded: number
  customPlantsReplaced: number
  /** The user's own perennials added from the backup, and ones replaced by the backup's. */
  customPerennialsAdded: number
  customPerennialsReplaced: number
}

export type MergeResult = {
  state: AppState
  conflicts: MergeConflict[]
  changes: MergeChanges
}

function noChanges(): MergeChanges {
  return {
    plants: 0,
    perennials: 0,
    doneTasks: 0,
    settings: [],
    noteYears: [],
    hydroNotes: false,
    hydroPlants: 0,
    unitsAdded: 0,
    unitsReplaced: 0,
    customPlantsAdded: 0,
    customPlantsReplaced: 0,
    customPerennialsAdded: 0,
    customPerennialsReplaced: 0,
  }
}

function isBlank(text: string): boolean {
  return text.trim() === ''
}

/** Collects conflicts and settles each one by the choice. */
class Merger {
  readonly conflicts: MergeConflict[] = []
  readonly changes = noChanges()

  readonly choice: MergeChoice

  constructor(choice: MergeChoice) {
    this.choice = choice
  }

  /**
   * The merged value of something both sides may have: the only one there is, or, when
   * both differ, a conflict settled by the choice. `taken` is true when the backup's value
   * replaces or fills in this side's.
   */
  pick<T>(
    mine: T | undefined,
    theirs: T | undefined,
    same: (a: T, b: T) => boolean,
    conflict: (mine: T, theirs: T) => MergeConflict,
  ): { value: T | undefined; taken: boolean } {
    if (theirs === undefined) return { value: mine, taken: false }
    if (mine === undefined) return { value: theirs, taken: true }
    if (same(mine, theirs)) return { value: mine, taken: false }
    this.conflicts.push(conflict(mine, theirs))
    return this.choice === 'backup' ? { value: theirs, taken: true } : { value: mine, taken: false }
  }

  /** Notes text: blank counts as none, so the other side's text is taken without asking. */
  pickText(mine: string, theirs: string, conflict: MergeConflict): { value: string; taken: boolean } {
    const result = this.pick(
      isBlank(mine) ? undefined : mine,
      isBlank(theirs) ? undefined : theirs,
      (a, b) => a === b,
      () => conflict,
    )
    return { value: result.value ?? mine, taken: result.taken }
  }
}

const equal = <T>(a: T, b: T) => a === b

function formatDate(date: IsoDate): string {
  return formatMonthDayYear(date)
}

function mergeSettings(m: Merger, mine: StoredSettings, theirs: StoredSettings): StoredSettings {
  const result: StoredSettings = { ...mine }
  const frost = [
    { field: 'lastFrost', label: 'Last spring frost', name: 'last spring frost' },
    { field: 'firstFrost', label: 'First fall frost', name: 'first fall frost' },
  ] as const
  for (const { field, label, name } of frost) {
    const { value, taken } = m.pick(mine[field], theirs[field], equal, (a, b) => ({
      key: field,
      text: `${label}: yours ${formatDate(a)}; backup’s ${formatDate(b)}`,
    }))
    if (value !== undefined) result[field] = value
    if (taken) m.changes.settings.push(name)
  }
  return result
}

function onOff(enabled: boolean): string {
  return enabled ? 'on' : 'off'
}

function everyWeeks(weeks: number): string {
  return weeks === 1 ? 'every week' : `every ${weeks} weeks`
}

function mergeFertilize(
  m: Merger,
  mine: FertilizeSettings,
  theirs: Partial<FertilizeSettings>,
): FertilizeSettings {
  const enabled = m.pick(mine.enabled, theirs.enabled, equal, (a, b) => ({
    key: 'fertilizeEnabled',
    text: `Fertilizing reminders: yours ${onOff(a)}; backup’s ${onOff(b)}`,
  }))
  const weeks = m.pick(mine.everyWeeks, theirs.everyWeeks, equal, (a, b) => ({
    key: 'fertilizeWeeks',
    text: `Fertilizing: yours ${everyWeeks(a)}; backup’s ${everyWeeks(b)}`,
  }))
  if (enabled.taken || weeks.taken) m.changes.settings.push('fertilizing settings')
  return {
    enabled: enabled.value ?? mine.enabled,
    everyWeeks: weeks.value ?? mine.everyWeeks,
  }
}

/** `mine` followed by the ids only in `theirs`. */
function union(mine: readonly string[], theirs: readonly string[]): string[] {
  return [...new Set([...mine, ...theirs])]
}

/** A plant's or perennial's name (both can have notes), or the id itself if unknown. */
function plantName(catalog: PlantCatalog, id: string): string {
  return catalog.byId.get(id)?.name ?? findPerennial(catalog, id)?.name ?? id
}

/** "a", "a and b", "a, b and c". */
function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

/** What differs between two custom plants with the same id, e.g. ["timings", "notes"]. */
function customPlantDifference(mine: Plant, theirs: Plant): string[] {
  const sameRange = (t: (typeof TIMINGS)[number]) =>
    mine[t]?.from === theirs[t]?.from && mine[t]?.to === theirs[t]?.to
  const parts: string[] = []
  if (mine.name !== theirs.name) parts.push('name')
  if (mine.feeding !== theirs.feeding) parts.push('feeding')
  if (!TIMINGS.every(sameRange)) parts.push('timings')
  if ((mine.notes ?? '') !== (theirs.notes ?? '')) parts.push('notes')
  return parts
}

function mergeCustomPlants(m: Merger, mine: readonly Plant[], theirs: readonly Plant[]): Plant[] {
  const result = [...mine]
  for (const plant of theirs) {
    const index = result.findIndex((p) => p.id === plant.id)
    if (index === -1) {
      result.push(plant)
      m.changes.customPlantsAdded += 1
      continue
    }
    const here = result[index]
    if (sameCustomPlant(here, plant)) continue
    m.conflicts.push({
      key: `customPlant:${plant.id}`,
      text: `Your plant “${here.name}”: different ${joinWords(customPlantDifference(here, plant))}`,
    })
    if (m.choice === 'backup') {
      result[index] = plant
      m.changes.customPlantsReplaced += 1
    }
  }
  // A plant from the backup may share a name with one here under another id (say, after a
  // rename); it gets " (2)" so the plant list never shows two plants with one name.
  return withUniqueNames(result)
}

/** What differs between two custom perennials with the same id, e.g. ["name", "care tasks"]. */
function customPerennialDifference(mine: Perennial, theirs: Perennial): string[] {
  const parts: string[] = []
  if (mine.name !== theirs.name) parts.push('name')
  if (!sameCare(mine.care, theirs.care)) parts.push('care tasks')
  if (mine.notes !== theirs.notes) parts.push('notes')
  return parts
}

function mergeCustomPerennials(
  m: Merger,
  mine: readonly Perennial[],
  theirs: readonly Perennial[],
): Perennial[] {
  const result = [...mine]
  for (const perennial of theirs) {
    const index = result.findIndex((p) => p.id === perennial.id)
    if (index === -1) {
      result.push(perennial)
      m.changes.customPerennialsAdded += 1
      continue
    }
    const here = result[index]
    if (sameCustomPerennial(here, perennial)) continue
    m.conflicts.push({
      key: `customPerennial:${perennial.id}`,
      text: `Your perennial “${here.name}”: different ${joinWords(customPerennialDifference(here, perennial))}`,
    })
    if (m.choice === 'backup') {
      result[index] = perennial
      m.changes.customPerennialsReplaced += 1
    }
  }
  // As with plants, a perennial from the backup whose name is taken here gets " (2)".
  return withUniquePerennialNames(result)
}

function isEmptyNote(note: PlantNote | undefined): boolean {
  return note === undefined || (isBlank(note.worked) && isBlank(note.change))
}

function sameNote(a: PlantNote, b: PlantNote): boolean {
  return a.worked === b.worked && a.change === b.change
}

function mergeYear(
  m: Merger,
  catalog: PlantCatalog,
  year: string,
  mine: YearNotes | undefined,
  theirs: YearNotes,
): YearNotes {
  let changed = false
  const general = m.pickText(mine?.general ?? '', theirs.general, {
    key: `notes:${year}:general`,
    text: `General notes, ${year}`,
  })
  changed ||= general.taken
  // A Map, then fromEntries, so an id such as "__proto__" stays a plain key.
  const plants = new Map(Object.entries(mine?.plants ?? {}))
  for (const [id, note] of Object.entries(theirs.plants)) {
    const here = plants.get(id)
    const { value, taken } = m.pick(
      isEmptyNote(here) ? undefined : here,
      isEmptyNote(note) ? undefined : note,
      sameNote,
      () => ({
        key: `notes:${year}:plant:${id}`,
        text: `Notes for ${plantName(catalog, id)}, ${year}`,
      }),
    )
    if (value !== undefined) plants.set(id, value)
    changed ||= taken
  }
  if (changed) m.changes.noteYears.push(year)
  return { general: general.value, plants: Object.fromEntries(plants) }
}

function mergeNotes(m: Merger, catalog: PlantCatalog, mine: Notes, theirs: Notes): Notes {
  const result = new Map(Object.entries(mine))
  for (const year of Object.keys(theirs).sort()) {
    result.set(year, mergeYear(m, catalog, year, result.get(year), theirs[year]))
  }
  return Object.fromEntries(result)
}

function sameSlots(a: readonly Slot[], b: readonly Slot[]): boolean {
  return a.length === b.length && a.every((slot, i) => slotValue(slot) === slotValue(b[i] ?? null))
}

/** What differs between two units with the same name, e.g. "size and plants". */
function unitDifference(mine: GrowUnit, theirs: GrowUnit, slots: readonly Slot[]): string[] {
  const parts: string[] = []
  if (mine.levels !== theirs.levels || mine.slotsPerLevel !== theirs.slotsPerLevel) parts.push('size')
  if (mine.nutrient !== theirs.nutrient) parts.push('nutrient strength')
  if (parts.length === 0 && !sameSlots(mine.slots, slots)) parts.push('plants')
  return parts
}

function mergeHydroponics(
  m: Merger,
  mine: HydroponicsState,
  theirs: HydroponicsState,
): HydroponicsState {
  const general = m.pickText(mine.notes, theirs.notes, {
    key: 'hydro:general',
    text: 'Hydroponics general notes',
  })
  let state: HydroponicsState = { ...mine, notes: general.value }
  if (general.taken) m.changes.hydroNotes = true

  // The backup's plant ids, mapped to the merged list's, for the units' slots.
  const ids = new Map<string, string>()
  for (const plant of theirs.plants) {
    const here = entryNamed(state.plants, plant.name)
    if (here !== undefined) {
      ids.set(plant.id, here.id)
      const notes = m.pickText(here.notes, plant.notes, {
        key: `hydro:plant:${here.name.toLocaleLowerCase('en')}`,
        text: `Hydroponics notes for ${here.name}`,
      })
      if (notes.taken) {
        state = setEntryNotes(state, here.id, notes.value)
        m.changes.hydroNotes = true
      }
      continue
    }
    const added = addEntry(state, plant.name)
    if (!added.ok) continue
    ids.set(plant.id, added.entry.id)
    state = setEntryNotes(added.state, added.entry.id, plant.notes)
    m.changes.hydroPlants += 1
  }

  const mapSlot = (slot: Slot): Slot => {
    if (slot === null || slot.kind !== 'entry') return slot
    const id = ids.get(slot.id)
    return id === undefined ? null : { kind: 'entry', id }
  }
  let units = [...state.units]
  for (const unit of theirs.units) {
    const slots = unit.slots.map(mapSlot)
    const index = units.findIndex((u) => unitNameKey(u.name) === unitNameKey(unit.name))
    if (index === -1) {
      units = [...units, { ...unit, id: nextUnitId(units), slots }]
      m.changes.unitsAdded += 1
      continue
    }
    const here = units[index]
    const difference = unitDifference(here, unit, slots)
    if (difference.length === 0) continue
    m.conflicts.push({
      key: `unit:${unitNameKey(unit.name)}`,
      text: `Unit “${here.name}”: different ${difference.join(' and ')}`,
    })
    if (m.choice === 'backup') {
      units = units.map((u, i) => (i === index ? { ...unit, id: here.id, slots } : u))
      m.changes.unitsReplaced += 1
    }
  }
  return { ...state, units }
}

/**
 * Merges a backup into the current state (see the rules at the top of this file), settling
 * every conflict by `choice`. The conflicts found are returned whatever the choice, so
 * mergeBackup(current, backup, 'mine').conflicts tells whether to ask first.
 */
export function mergeBackup(current: AppState, backup: BackupData, choice: MergeChoice): MergeResult {
  const m = new Merger(choice)
  const settings = mergeSettings(m, current.settings, backup.settings)
  const fertilize = mergeFertilize(m, current.fertilize, backup.fertilize)
  const customPlants = mergeCustomPlants(m, current.customPlants, backup.customPlants)
  const customPerennials = mergeCustomPerennials(
    m,
    current.customPerennials,
    backup.customPerennials,
  )

  const selectedPlantIds = union(current.selectedPlantIds, backup.selectedPlantIds)
  const fallCropPlantIds = union(current.fallCropPlantIds, backup.fallCropPlantIds)
  const before = new Set([...current.selectedPlantIds, ...current.fallCropPlantIds])
  m.changes.plants = new Set([...selectedPlantIds, ...fallCropPlantIds].filter((id) => !before.has(id))).size
  const perennialIds = union(current.perennialIds, backup.perennialIds)
  m.changes.perennials = perennialIds.length - current.perennialIds.length
  const done = union(current.done, backup.done)
  m.changes.doneTasks = done.length - current.done.length

  const catalog = buildCatalog(customPlants, customPerennials)
  const notes = mergeNotes(m, catalog, current.notes, backup.notes)
  const hydroponics = mergeHydroponics(m, current.hydroponics, backup.hydroponics)
  return {
    state: {
      ...current,
      settings,
      fertilize,
      selectedPlantIds,
      fallCropPlantIds,
      perennialIds,
      done,
      notes,
      hydroponics,
      customPlants,
      customPerennials,
    },
    conflicts: m.conflicts,
    changes: m.changes,
  }
}

/**
 * Whether nothing has been entered here yet: the state is the default one (see
 * defaultState), apart from the view and Show completed, which are only how the plan is
 * shown. Blank notes being typed don't count. Restoring into such a browser (say, the first
 * visit to a new computer) takes the backup's values without asking, since the defaults
 * here, such as the fertilizing settings, were never the user's choice.
 */
export function hasNoUserData(state: AppState): boolean {
  const fertilize = defaultFertilizeSettings()
  const { hydroponics } = state
  return (
    state.settings.lastFrost === undefined &&
    state.settings.firstFrost === undefined &&
    state.selectedPlantIds.length === 0 &&
    state.fallCropPlantIds.length === 0 &&
    state.perennialIds.length === 0 &&
    state.customPlants.length === 0 &&
    state.customPerennials.length === 0 &&
    state.done.length === 0 &&
    state.fertilize.enabled === fertilize.enabled &&
    state.fertilize.everyWeeks === fertilize.everyWeeks &&
    Object.keys(pruneNotes(state.notes)).length === 0 &&
    hydroponics.units.length === 0 &&
    hydroponics.plants.length === 0 &&
    isBlank(hydroponics.notes)
  )
}

/** The conflicts restoring a backup would ask about; none means it can merge straight away. */
export function backupConflicts(current: AppState, backup: BackupData): MergeConflict[] {
  return mergeBackup(current, backup, 'mine').conflicts
}

/** Whether two lists name the same conflicts (in any order). */
export function sameConflicts(a: readonly MergeConflict[], b: readonly MergeConflict[]): boolean {
  const keys = new Set(a.map((c) => c.key))
  return a.length === b.length && b.every((c) => keys.has(c.key))
}

/** Whether a merge changed anything here. */
export function hasChanges(changes: MergeChanges): boolean {
  return changeParts(changes).length > 0
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

function changeParts(changes: MergeChanges): string[] {
  const parts: string[] = []
  // "Your own plants", as the plant list calls them.
  if (changes.customPlantsAdded > 0) {
    parts.push(count(changes.customPlantsAdded, 'plant of your own', 'plants of your own'))
  }
  if (changes.customPlantsReplaced > 0) {
    parts.push(
      count(changes.customPlantsReplaced, 'plant of your own replaced', 'plants of your own replaced'),
    )
  }
  if (changes.customPerennialsAdded > 0) {
    parts.push(
      count(changes.customPerennialsAdded, 'perennial of your own', 'perennials of your own'),
    )
  }
  if (changes.customPerennialsReplaced > 0) {
    parts.push(
      count(
        changes.customPerennialsReplaced,
        'perennial of your own replaced',
        'perennials of your own replaced',
      ),
    )
  }
  if (changes.plants > 0) parts.push(count(changes.plants, 'plant', 'plants'))
  if (changes.perennials > 0) parts.push(count(changes.perennials, 'perennial', 'perennials'))
  if (changes.doneTasks > 0) parts.push(count(changes.doneTasks, 'done task', 'done tasks'))
  parts.push(...changes.settings)
  if (changes.noteYears.length > 0) {
    parts.push(`notes for ${count(changes.noteYears.length, 'year', 'years')}`)
  }
  if (changes.hydroNotes) parts.push('hydroponics notes')
  if (changes.hydroPlants > 0) {
    parts.push(count(changes.hydroPlants, 'hydroponic plant', 'hydroponic plants'))
  }
  if (changes.unitsAdded > 0) {
    parts.push(`${count(changes.unitsAdded, 'hydroponic unit', 'hydroponic units')} added`)
  }
  if (changes.unitsReplaced > 0) {
    parts.push(`${count(changes.unitsReplaced, 'hydroponic unit', 'hydroponic units')} replaced`)
  }
  return parts
}

/**
 * The announcement after a restore, e.g. "Restored: 3 plants, notes for 2 years, 1
 * hydroponic unit added; 2 conflicts kept as yours."
 */
export function restoreSummary(result: MergeResult, choice: MergeChoice): string {
  const parts = changeParts(result.changes)
  const conflicts = result.conflicts.length
  const settled =
    conflicts === 0
      ? ''
      : `${count(conflicts, 'conflict', 'conflicts')} ${choice === 'mine' ? 'kept as yours' : 'replaced with the backup’s'}`
  if (parts.length === 0) {
    return settled === ''
      ? 'Nothing to restore: you already have everything in that backup.'
      : `Nothing new in that backup; ${settled}.`
  }
  return `Restored: ${parts.join(', ')}${settled === '' ? '' : `; ${settled}`}.`
}
