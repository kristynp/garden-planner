// Pure helpers for the week view (Sunday to Saturday).
// Works from IsoDate strings only, so no date can shift by a day in any time zone.

import { dayOfWeek, eventDateRange } from './calendar'
import { addDays, compareDates, parseIsoDate, type IsoDate } from './dates'
import { formatMonthDay, formatMonthDayYear } from './format'
import type { ScheduleEvent } from './schedule'
import { isDone } from './tasks'

/** The Sunday that starts the week containing `date`. */
export function weekStart(date: IsoDate): IsoDate {
  return addDays(date, -dayOfWeek(date))
}

/** The Saturday that ends the week starting on `start`. */
export function weekEnd(start: IsoDate): IsoDate {
  return addDays(start, 6)
}

/** Adds (or, if negative, subtracts) whole weeks to a week start. */
export function addWeeksToStart(start: IsoDate, weeks: number): IsoDate {
  if (!Number.isInteger(weeks)) throw new Error(`weeks must be an integer, got ${weeks}`)
  return addDays(start, weeks * 7)
}

/**
 * "Mar 21 – 27, 2027", "Mar 28 – Apr 3, 2027", or across a year end
 * "Dec 26, 2027 – Jan 1, 2028".
 */
export function formatWeekRange(start: IsoDate): string {
  const end = weekEnd(start)
  const s = parseIsoDate(start)
  const e = parseIsoDate(end)
  if (s.year !== e.year) return `${formatMonthDayYear(start)} – ${formatMonthDayYear(end)}`
  if (s.month !== e.month) return `${formatMonthDay(start)} – ${formatMonthDay(end)}, ${e.year}`
  return `${formatMonthDay(start)} – ${e.day}, ${e.year}`
}

export function isDateInWeek(date: IsoDate, start: IsoDate): boolean {
  return compareDates(start, date) <= 0 && compareDates(date, weekEnd(start)) <= 0
}

/** "This week: Mar 21 – 27, 2027" when the week holds today, else "Week of Mar 21 – 27, 2027". */
export function weekHeading(start: IsoDate, today: IsoDate): string {
  const range = formatWeekRange(start)
  return isDateInWeek(today, start) ? `This week: ${range}` : `Week of ${range}`
}

/** Announced after moving to a week: "Showing this week: …" or "Showing week of …". */
export function weekAnnouncement(start: IsoDate, today: IsoDate): string {
  const range = formatWeekRange(start)
  return isDateInWeek(today, start) ? `Showing this week: ${range}` : `Showing week of ${range}`
}

/** "Go to the week of Mar 21, 2027" */
export function goToWeekLabel(start: IsoDate): string {
  return `Go to the week of ${formatMonthDayYear(start)}`
}

/** Events whose window (start to end, inclusive) overlaps the week, in input order. */
export function eventsInWeek(events: readonly ScheduleEvent[], start: IsoDate): ScheduleEvent[] {
  const end = weekEnd(start)
  return events.filter((e) => compareDates(e.start, end) <= 0 && compareDates(start, e.end) <= 0)
}

export type WeekGroups = {
  /** The window opens this week. */
  starting: ScheduleEvent[]
  /** Opened before this week and closes this week. */
  lastChance: ScheduleEvent[]
  /** Opened before this week and closes after it. */
  stillOpen: ScheduleEvent[]
}

/**
 * Sorts the events that overlap the week into groups. Each group keeps input order, so
 * pass events already sorted (by start date, then step and catalog order).
 */
export function groupWeekEvents(events: readonly ScheduleEvent[], start: IsoDate): WeekGroups {
  const end = weekEnd(start)
  const groups: WeekGroups = { starting: [], lastChance: [], stillOpen: [] }
  for (const event of eventsInWeek(events, start)) {
    if (compareDates(event.start, start) >= 0) groups.starting.push(event)
    else if (compareDates(event.end, end) <= 0) groups.lastChance.push(event)
    else groups.stillOpen.push(event)
  }
  return groups
}

/** The first week (holding the earliest start) and last week (holding the latest end). */
export function eventWeekRange(
  events: readonly ScheduleEvent[],
): { first: IsoDate; last: IsoDate } | undefined {
  const range = eventDateRange(events)
  return range && { first: weekStart(range.first), last: weekStart(range.last) }
}

/** Whether there is a week with events before / after the week starting on `start`. */
export function weekNavBounds(
  start: IsoDate,
  events: readonly ScheduleEvent[],
): { hasPrevious: boolean; hasNext: boolean } {
  const range = eventWeekRange(events)
  if (range === undefined) return { hasPrevious: false, hasNext: false }
  return {
    hasPrevious: compareDates(range.first, start) < 0,
    hasNext: compareDates(start, range.last) < 0,
  }
}

export function isWeekInRange(start: IsoDate, events: readonly ScheduleEvent[]): boolean {
  const range = eventWeekRange(events)
  return (
    range !== undefined &&
    compareDates(range.first, start) <= 0 &&
    compareDates(start, range.last) <= 0
  )
}

function earliestStart(events: readonly ScheduleEvent[]): IsoDate | undefined {
  let earliest: IsoDate | undefined
  for (const e of events) {
    if (earliest === undefined || compareDates(e.start, earliest) < 0) earliest = e.start
  }
  return earliest
}

/**
 * The week to show first: today's week if a task still to do overlaps it, or today falls
 * between the earliest start and the latest end. Otherwise the week of the earliest
 * to-do task's start, or of the earliest task if all are done. With no events, today's week.
 */
export function initialWeek(
  events: readonly ScheduleEvent[],
  done: ReadonlySet<string>,
  today: IsoDate,
): IsoDate {
  const current = weekStart(today)
  const range = eventDateRange(events)
  if (range === undefined) return current
  const todo = events.filter((e) => !isDone(e, done))
  if (eventsInWeek(todo, current).length > 0) return current
  if (compareDates(range.first, today) <= 0 && compareDates(today, range.last) <= 0) return current
  return weekStart(earliestStart(todo) ?? range.first)
}

/** The week of the earliest to-do task that starts after the week, or undefined if none. */
export function nextTodoWeek(
  events: readonly ScheduleEvent[],
  done: ReadonlySet<string>,
  start: IsoDate,
): IsoDate | undefined {
  const end = weekEnd(start)
  const later = events.filter((e) => !isDone(e, done) && compareDates(e.start, end) > 0)
  const earliest = earliestStart(later)
  return earliest === undefined ? undefined : weekStart(earliest)
}
