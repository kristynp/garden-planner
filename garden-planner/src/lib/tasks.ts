// Done state for tasks (planting steps and fertilizing reminders): keys, toggling,
// filtering and the related wording.
// Pure functions only; App keeps the list of done keys in state and storage.

import { eventLabel } from './agenda'
import type { PlantCatalog } from './catalog'
import { formatWeekdayDate } from './calendar'
import type { IsoDate } from './dates'
import { isValidIsoDate, parseIsoDate } from './dates'
import { EVENT_LABELS } from './format'
import { CARE_ACTIONS, PERENNIAL_ID_PREFIX } from './perennials'
import type { EventKind, ScheduleEvent } from './schedule'

const PLANT_KINDS = (Object.keys(EVENT_LABELS) as EventKind[]).filter(
  (k) => k !== 'fertilize' && k !== 'perennialCare',
)
const PLANT_TASK_KEY_PATTERN = new RegExp(`^.+-(${PLANT_KINDS.join('|')})-\\d{4}$`)
const CARE_TASK_KEY_PATTERN = new RegExp(
  `^${PERENNIAL_ID_PREFIX}[a-z0-9]+(-[a-z0-9]+)*-(${CARE_ACTIONS.join('|')})-\\d{4}$`,
)
const FERTILIZE_KEY_PREFIX = 'garden-fertilize-'

/**
 * A plant step's key, "tomato-startIndoors-2027": stable per plant, step and start year,
 * but not the exact dates, so a task stays done when the frost dates move within the year.
 * A start that moves into another year is a new task.
 *
 * A perennial care task's key, "perennial-lilac-prune-2027", works the same way: stable per
 * perennial, action and start year (a perennial has at most one task per action), so each
 * year's task is its own and the same task stays done within a year.
 *
 * A fertilize task's key, "garden-fertilize-2027-05-19", is its date: the reminders repeat,
 * so each one is its own task. Moving the last frost date (or the interval) moves the
 * dates, so earlier done marks no longer match. The .ics UID is built from the same key.
 */
export function taskKey(event: ScheduleEvent): string {
  if (event.kind === 'fertilize') return `${FERTILIZE_KEY_PREFIX}${event.start}`
  const year = String(parseIsoDate(event.start).year).padStart(4, '0')
  if (event.kind === 'perennialCare') return `${event.perennialId}-${event.action}-${year}`
  return `${event.plantId}-${event.kind}-${year}`
}

/** Whether a stored value has the shape of a task key. */
export function isTaskKey(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (value.startsWith(FERTILIZE_KEY_PREFIX)) {
    return isValidIsoDate(value.slice(FERTILIZE_KEY_PREFIX.length))
  }
  return PLANT_TASK_KEY_PATTERN.test(value) || CARE_TASK_KEY_PATTERN.test(value)
}

const PLANT_TASK_SUFFIX_PATTERN = new RegExp(`^(${PLANT_KINDS.join('|')})-\\d{4}$`)

/**
 * Whether a done key is one of `plantId`'s steps ("tomato-startIndoors-2027"). Exact: the
 * key for "custom-pea-2" is not one of "custom-pea"'s.
 */
export function isTaskForPlant(key: string, plantId: string): boolean {
  const prefix = `${plantId}-`
  return key.startsWith(prefix) && PLANT_TASK_SUFFIX_PATTERN.test(key.slice(prefix.length))
}

const CARE_TASK_SUFFIX_PATTERN = new RegExp(`^(${CARE_ACTIONS.join('|')})-\\d{4}$`)

/**
 * Whether a done key is one of `perennialId`'s care tasks ("perennial-custom-rose-prune-2027").
 * Exact: the key for "perennial-custom-rose-2" is not one of "perennial-custom-rose"'s.
 */
export function isTaskForPerennial(key: string, perennialId: string): boolean {
  const prefix = `${perennialId}-`
  return key.startsWith(prefix) && CARE_TASK_SUFFIX_PATTERN.test(key.slice(prefix.length))
}

export function isDone(event: ScheduleEvent, done: ReadonlySet<string>): boolean {
  return done.has(taskKey(event))
}

/** A new list with `key` added (once) or removed; never mutates `done`. */
export function setDone(done: readonly string[], key: string, value: boolean): string[] {
  const others = done.filter((k) => k !== key)
  return value ? [...others, key] : others
}

/** The events to show: all of them with `showCompleted`, otherwise only those not done. */
export function visibleEvents(
  events: readonly ScheduleEvent[],
  done: ReadonlySet<string>,
  showCompleted: boolean,
): ScheduleEvent[] {
  return showCompleted ? [...events] : events.filter((e) => !isDone(e, done))
}

/** How many of `events` are done (keys for other plants or years don't count). */
export function countDone(events: readonly ScheduleEvent[], done: ReadonlySet<string>): number {
  return events.filter((e) => isDone(e, done)).length
}

/** Splits events into those still to do and those done, each keeping input (date) order. */
export function splitByDone(
  events: readonly ScheduleEvent[],
  done: ReadonlySet<string>,
): { todo: ScheduleEvent[]; done: ScheduleEvent[] } {
  return {
    todo: events.filter((e) => !isDone(e, done)),
    done: events.filter((e) => isDone(e, done)),
  }
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * Progress shown beside the schedule summary, or undefined when nothing is done:
 * "1 task done, 2 to do." or, when all are done, "All 3 tasks are done." Counts every
 * task, fertilizing reminders included, so it says "tasks", not "planting dates".
 */
export function summarizeProgress(total: number, doneCount: number): string | undefined {
  if (total <= 0 || doneCount <= 0) return undefined
  const done = Math.min(doneCount, total)
  if (done === total) {
    return total === 1 ? 'Your 1 task is done.' : `All ${total} tasks are done.`
  }
  return `${plural(done, 'task', 'tasks')} done, ${total - done} to do.`
}

/**
 * One sentence for a chosen calendar day, counting all of its tasks whether shown or not:
 * "Tasks for Wed, Mar 24, 2027: 2 to do, 1 done." or "…: none."
 */
export function summarizeDay(
  date: IsoDate,
  events: readonly ScheduleEvent[],
  done: ReadonlySet<string>,
): string {
  const doneCount = countDone(events, done)
  const todo = events.length - doneCount
  const parts = [todo > 0 && `${todo} to do`, doneCount > 0 && `${doneCount} done`].filter(Boolean)
  return `Tasks for ${formatWeekdayDate(date)}: ${parts.length > 0 ? parts.join(', ') : 'none'}.`
}

/** "Tomato: Start seeds indoors marked done." or "… marked not done." (see eventLabel) */
export function doneAnnouncement(
  event: ScheduleEvent,
  done: boolean,
  catalog: PlantCatalog,
): string {
  return `${eventLabel(event, catalog)} marked ${done ? 'done' : 'not done'}.`
}

/** "1 done task hidden." */
export function hiddenDoneText(count: number): string {
  return `${count} done ${count === 1 ? 'task' : 'tasks'} hidden.`
}

/**
 * Where focus goes when the task `key` is hidden: the next key in the list, else the
 * previous one, else undefined (the caller picks a fallback).
 */
export function focusTargetAfterHide(keys: readonly string[], key: string): string | undefined {
  const index = keys.indexOf(key)
  if (index === -1) return undefined
  return keys[index + 1] ?? keys[index - 1]
}
