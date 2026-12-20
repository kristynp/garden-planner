// The user's own perennials: perennials that aren't in the built-in list (see
// lib/perennials), with yearly care tasks the user enters as week ranges from a frost date,
// like the built-in ones. Pure functions only: checking the add/edit form, sanitizing
// stored data, making ids, and adding, editing and deleting a perennial in the app state.
// Mirrors lib/customPlants.

import type { PlantCatalog } from './catalog'
import {
  MAX_CUSTOM_PLANT_NAME_LENGTH,
  MAX_TIMING_WEEK,
  MIN_TIMING_WEEK,
  nameKey,
  normalizePlantName,
  parseWeek,
  sanitizeRange,
  slug,
  uniqueName,
} from './customPlants'
import { removePlantNotes } from './notes'
import {
  CARE_ACTION_LABELS,
  CARE_ACTIONS,
  PERENNIAL_ID_PREFIX,
  PERENNIALS,
  type CareAction,
  type CareTask,
  type FrostAnchor,
  type Perennial,
  type YearRange,
} from './perennials'
import type { AppState } from './storage'
import { isTaskForPerennial } from './tasks'

/** Every custom perennial id starts with this, and no built-in one does (a test checks). */
export const CUSTOM_PERENNIAL_ID_PREFIX = `${PERENNIAL_ID_PREFIX}custom-`
export const MAX_CUSTOM_PERENNIAL_NAME_LENGTH = MAX_CUSTOM_PLANT_NAME_LENGTH
export const MAX_CUSTOM_PERENNIAL_NOTES_LENGTH = 1000
/** As in the built-in list: the detail is shown with the action, so it stays short. */
export const MAX_CARE_DETAIL_LENGTH = 45
/** "Every 2 years" is the least; every year is the default (no value). */
export const MIN_EVERY_YEARS = 2
export const MAX_EVERY_YEARS = 20
/** Generous: it only guards against junk in stored data. */
export const MAX_CUSTOM_PERENNIALS = 500

const MAX_ID_LENGTH = 80
const ID_PATTERN = /^perennial-custom-[a-z0-9]+(-[a-z0-9]+)*$/

export const FROST_ANCHORS: readonly FrostAnchor[] = ['lastFrost', 'firstFrost']

export const FROST_ANCHOR_LABELS: Record<FrostAnchor, string> = {
  lastFrost: 'Last spring frost',
  firstFrost: 'First fall frost',
}

/** What a custom perennial holds besides its id. */
export type CustomPerennialSettings = Pick<Perennial, 'name' | 'notes' | 'care'>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCareAction(value: unknown): value is CareAction {
  return CARE_ACTIONS.some((action) => action === value)
}

function isFrostAnchor(value: unknown): value is FrostAnchor {
  return FROST_ANCHORS.some((anchor) => anchor === value)
}

function isEveryYear(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_EVERY_YEARS &&
    value <= MAX_EVERY_YEARS
  )
}

function sanitizeEveryYears(value: unknown): YearRange | undefined {
  if (!isRecord(value) || !isEveryYear(value.from) || !isEveryYear(value.to)) return undefined
  return value.from <= value.to ? { from: value.from, to: value.to } : undefined
}

/** One stored care task, checked; undefined if anything about it is wrong. */
function sanitizeCareTask(raw: unknown): CareTask | undefined {
  if (!isRecord(raw)) return undefined
  const { action, relativeTo, everyYears, detail } = raw
  if (!isCareAction(action) || !isFrostAnchor(relativeTo)) return undefined
  const weeks = sanitizeRange(raw.weeks)
  if (weeks === undefined) return undefined
  const task: CareTask = { action, relativeTo, weeks }
  if (everyYears !== undefined) {
    const years = sanitizeEveryYears(everyYears)
    if (years === undefined) return undefined
    task.everyYears = years
  }
  if (detail !== undefined) {
    if (typeof detail !== 'string') return undefined
    const clean = detail.trim()
    if (clean.length > MAX_CARE_DETAIL_LENGTH) return undefined
    if (clean !== '') task.detail = clean
  }
  return task
}

/**
 * A perennial's care tasks, checked: one to six, each valid, and at most one per action
 * (so each task's done key is unique); undefined if any of that fails.
 */
function sanitizeCare(raw: unknown): CareTask[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > CARE_ACTIONS.length) return undefined
  const care: CareTask[] = []
  for (const item of raw) {
    const task = sanitizeCareTask(item)
    if (task === undefined || care.some((t) => t.action === task.action)) return undefined
    care.push(task)
  }
  return care
}

/** One stored custom perennial, checked; undefined if anything about it is wrong. */
function sanitizeCustomPerennial(raw: unknown): Perennial | undefined {
  if (!isRecord(raw)) return undefined
  const { id, name, notes } = raw
  if (typeof id !== 'string' || id.length > MAX_ID_LENGTH || !ID_PATTERN.test(id)) return undefined
  if (typeof name !== 'string') return undefined
  const cleanName = normalizePlantName(name)
  if (cleanName === '') return undefined
  const care = sanitizeCare(raw.care)
  if (care === undefined) return undefined
  const cleanNotes =
    typeof notes === 'string' ? notes.trim().slice(0, MAX_CUSTOM_PERENNIAL_NOTES_LENGTH) : ''
  return { id, name: cleanName, notes: cleanNotes, care }
}

/**
 * The perennials, renamed where needed so no two perennials share a name (ignoring case and
 * extra spaces) with each other or a built-in perennial: a later clash gets " (2)", " (3)",
 * … So each checkbox name ("In my garden Rose") stays unique even when stored or restored
 * data has clashes the form would have refused. Earlier perennials keep their names.
 */
export function withUniquePerennialNames(perennials: readonly Perennial[]): Perennial[] {
  const taken = new Set(PERENNIALS.map((p) => nameKey(p.name)))
  return perennials.map((perennial) => {
    const name = uniqueName(perennial.name, taken)
    taken.add(nameKey(name))
    return name === perennial.name ? perennial : { ...perennial, name }
  })
}

/**
 * The user's own perennials from stored (or backed-up) data. Bad entries are dropped and the
 * rest kept; a repeated id keeps the first; clashing names are made unique (see
 * withUniquePerennialNames). Only known fields are copied. Never throws.
 */
export function sanitizeCustomPerennials(raw: unknown): Perennial[] {
  if (!Array.isArray(raw)) return []
  const perennials: Perennial[] = []
  const ids = new Set<string>()
  for (const item of raw) {
    if (perennials.length >= MAX_CUSTOM_PERENNIALS) break
    const perennial = sanitizeCustomPerennial(item)
    if (perennial === undefined || ids.has(perennial.id)) continue
    ids.add(perennial.id)
    perennials.push(perennial)
  }
  return withUniquePerennialNames(perennials)
}

function sameRange(a: { from: number; to: number } | undefined, b: typeof a): boolean {
  return a?.from === b?.from && a?.to === b?.to
}

function sameTask(a: CareTask, b: CareTask): boolean {
  return (
    a.action === b.action &&
    a.relativeTo === b.relativeTo &&
    sameRange(a.weeks, b.weeks) &&
    sameRange(a.everyYears, b.everyYears) &&
    (a.detail ?? '') === (b.detail ?? '')
  )
}

/** Whether two lists of care tasks are the same, in the same order. */
export function sameCare(a: readonly CareTask[], b: readonly CareTask[]): boolean {
  return a.length === b.length && a.every((task, i) => sameTask(task, b[i]))
}

/** Whether two custom perennials hold the same things (ids aside). */
export function sameCustomPerennial(a: CustomPerennialSettings, b: CustomPerennialSettings): boolean {
  return a.name === b.name && a.notes === b.notes && sameCare(a.care, b.care)
}

/**
 * A new id for a custom perennial named `name`: "perennial-custom-" plus the name in
 * lowercase letters, digits and dashes, with "-2", "-3", … added if taken. Built from the
 * name, like custom plant ids, so the same perennial added on two devices merges as one.
 * Never clashes with a built-in perennial (none starts with "perennial-custom-"), a plant
 * (no plant id starts with "perennial-") or an id in `taken`.
 */
export function newCustomPerennialId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  for (const perennial of PERENNIALS) used.add(perennial.id)
  const base = `${CUSTOM_PERENNIAL_ID_PREFIX}${slug(name)}`
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

// The add and edit form

/** One care task row as typed. `key` tells rows apart (React keys, field ids). */
export type CareTaskFields = {
  key: string
  action: CareAction
  relativeTo: FrostAnchor
  from: string
  to: string
  /** "", "3" or "3–5". */
  everyYears: string
  detail: string
}

/** The form's fields as typed. */
export type CustomPerennialFields = {
  name: string
  notes: string
  tasks: CareTaskFields[]
}

/** A task row's errors, by field. */
export type CareTaskErrors = Partial<Record<'action' | 'weeks' | 'everyYears' | 'detail', string>>

/** Errors: the name, the tasks as a whole (none), and each task row's by its key. */
export type CustomPerennialErrors = {
  name?: string
  tasks?: string
  rows?: Record<string, CareTaskErrors>
}

export type CustomPerennialResult =
  | { ok: true; settings: CustomPerennialSettings }
  | { ok: false; errors: CustomPerennialErrors }

/**
 * A new, blank task row: the first action no row uses yet (or the first action, if all are
 * used), from the last spring frost, with a key no row has.
 */
export function newCareTaskFields(tasks: readonly CareTaskFields[]): CareTaskFields {
  const used = new Set(tasks.map((t) => t.action))
  const action = CARE_ACTIONS.find((a) => !used.has(a)) ?? CARE_ACTIONS[0]
  const numbers = tasks.map((t) => Number(t.key.slice(1))).filter(Number.isInteger)
  const key = `t${Math.max(0, ...numbers) + 1}`
  return { key, action, relativeTo: 'lastFrost', from: '', to: '', everyYears: '', detail: '' }
}

/** A blank form with one task row. */
export function emptyCustomPerennialFields(): CustomPerennialFields {
  return { name: '', notes: '', tasks: [newCareTaskFields([])] }
}

/** How often, as typed in the form: "3", or "3–5". */
export function everyYearsFieldText({ from, to }: YearRange): string {
  return from === to ? String(from) : `${from}–${to}`
}

/** The form's fields for an existing perennial, for editing. */
export function customPerennialFieldsOf(perennial: Perennial): CustomPerennialFields {
  const tasks: CareTaskFields[] = perennial.care.map((task, i) => ({
    key: `t${i + 1}`,
    action: task.action,
    relativeTo: task.relativeTo,
    from: String(task.weeks.from),
    to: String(task.weeks.to),
    everyYears: task.everyYears === undefined ? '' : everyYearsFieldText(task.everyYears),
    detail: task.detail ?? '',
  }))
  return { name: perennial.name, notes: perennial.notes, tasks }
}

export const EMPTY_PERENNIAL_NAME_ERROR = 'Enter a name for the perennial.'
export const NO_CARE_TASKS_ERROR = 'Add at least one care task.'

export function duplicatePerennialNameError(name: string): string {
  return `There’s already a perennial named ${name}.`
}

/**
 * How often, typed: blank (every year), one number ("3"), or a range ("3–5", "3-5" or
 * "3 to 5"). Undefined if it can't be read.
 */
export function parseEveryYears(text: string): { range?: YearRange } | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return {}
  const match = /^(\d{1,2})(?:\s*(?:-|–|—|to)\s*(\d{1,2}))?$/i.exec(trimmed)
  if (match === null) return undefined
  const from = Number(match[1])
  const to = match[2] === undefined ? from : Number(match[2])
  if (!isEveryYear(from) || !isEveryYear(to) || from > to) return undefined
  return { range: { from, to } }
}

/** One task row, checked on its own: its task, or its errors. */
function checkTaskRow(row: CareTaskFields): { task?: CareTask; errors: CareTaskErrors } {
  const errors: CareTaskErrors = {}
  const label = CARE_ACTION_LABELS[row.action]
  const fromText = row.from.trim()
  const toText = row.to.trim()
  const from = parseWeek(fromText)
  const to = parseWeek(toText)
  if (fromText === '' || toText === '') {
    errors.weeks = `${label}: enter both the earliest and the latest week.`
  } else if (
    from === undefined ||
    to === undefined ||
    from < MIN_TIMING_WEEK ||
    from > MAX_TIMING_WEEK ||
    to < MIN_TIMING_WEEK ||
    to > MAX_TIMING_WEEK
  ) {
    errors.weeks = `${label}: enter whole numbers of weeks from ${MIN_TIMING_WEEK} to ${MAX_TIMING_WEEK}.`
  } else if (from > to) {
    errors.weeks = `${label}: the earliest week has to be on or before the latest.`
  }
  const every = parseEveryYears(row.everyYears)
  if (every === undefined) {
    errors.everyYears = `${label}: enter how many years, such as 3 or 3–5, from ${MIN_EVERY_YEARS} to ${MAX_EVERY_YEARS}. Leave it blank for every year.`
  }
  const detail = row.detail.trim()
  if (detail.length > MAX_CARE_DETAIL_LENGTH) {
    errors.detail = `${label}: keep the detail to ${MAX_CARE_DETAIL_LENGTH} characters or fewer.`
  }
  if (Object.keys(errors).length > 0 || from === undefined || to === undefined) return { errors }
  const task: CareTask = { action: row.action, relativeTo: row.relativeTo, weeks: { from, to } }
  if (every?.range !== undefined) task.everyYears = every.range
  if (detail !== '') task.detail = detail
  return { task, errors }
}

/**
 * Checks the add/edit form. The name is required and must differ (ignoring case and extra
 * spaces) from every other perennial, built-in or custom, so each checkbox's name stays
 * unique; `editingId` is the perennial being edited, which may keep its own name. At least
 * one care task is required, each action used once (a later row repeating one gets the
 * error), and each task needs both weeks; how often and the detail are optional. Notes are
 * optional.
 */
export function checkCustomPerennialFields(
  fields: CustomPerennialFields,
  catalog: PlantCatalog,
  editingId?: string,
): CustomPerennialResult {
  const errors: CustomPerennialErrors = {}
  const name = normalizePlantName(fields.name)
  if (name === '') {
    errors.name = EMPTY_PERENNIAL_NAME_ERROR
  } else {
    const other = catalog.perennials.find(
      (p) => p.id !== editingId && nameKey(p.name) === nameKey(name),
    )
    if (other !== undefined) errors.name = duplicatePerennialNameError(other.name)
  }
  if (fields.tasks.length === 0) errors.tasks = NO_CARE_TASKS_ERROR

  const care: CareTask[] = []
  const rows: Record<string, CareTaskErrors> = {}
  const seen = new Set<CareAction>()
  for (const row of fields.tasks) {
    const { task, errors: rowErrors } = checkTaskRow(row)
    if (seen.has(row.action)) {
      rowErrors.action = `${CARE_ACTION_LABELS[row.action]} is already used by another task. Choose a different action, or remove this task.`
    }
    seen.add(row.action)
    if (Object.keys(rowErrors).length > 0) rows[row.key] = rowErrors
    else if (task !== undefined) care.push(task)
  }
  if (Object.keys(rows).length > 0) errors.rows = rows
  if (Object.keys(errors).length > 0) return { ok: false, errors }

  const notes = fields.notes.trim().slice(0, MAX_CUSTOM_PERENNIAL_NOTES_LENGTH)
  return { ok: true, settings: { name, notes, care } }
}

// Changing the app state

function perennialFrom(id: string, settings: CustomPerennialSettings): Perennial {
  return { id, name: settings.name, notes: settings.notes, care: settings.care.map((t) => ({ ...t })) }
}

/** Adds a custom perennial (settings already checked), not in the garden yet. */
export function addCustomPerennial<T extends Pick<AppState, 'customPerennials'>>(
  state: T,
  settings: CustomPerennialSettings,
): { state: T; id: string } {
  const id = newCustomPerennialId(
    settings.name,
    state.customPerennials.map((p) => p.id),
  )
  return {
    state: { ...state, customPerennials: [...state.customPerennials, perennialFrom(id, settings)] },
    id,
  }
}

/** Replaces a custom perennial's settings, keeping its id, so its choice, done tasks and notes stay. */
export function editCustomPerennial<T extends Pick<AppState, 'customPerennials'>>(
  state: T,
  id: string,
  settings: CustomPerennialSettings,
): T {
  return {
    ...state,
    customPerennials: state.customPerennials.map((p) =>
      p.id === id ? perennialFrom(id, settings) : p,
    ),
  }
}

/** Deletes a custom perennial, and with it its place in the garden, its done tasks and its notes. */
export function deleteCustomPerennial<
  T extends Pick<AppState, 'customPerennials' | 'perennialIds' | 'done' | 'notes'>,
>(state: T, id: string): T {
  return {
    ...state,
    customPerennials: state.customPerennials.filter((p) => p.id !== id),
    perennialIds: state.perennialIds.filter((p) => p !== id),
    done: state.done.filter((key) => !isTaskForPerennial(key, id)),
    notes: removePlantNotes(state.notes, id),
  }
}

/** The question asked before deleting a custom perennial. */
export function deletePerennialQuestion(name: string): string {
  return `Delete ${name}? This also removes it from your plan, along with its done tasks and its notes from every year.`
}
