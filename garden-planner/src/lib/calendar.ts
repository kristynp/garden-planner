// Pure helpers for the month-grid calendar view.
// Works from IsoDate parts and UTC only (never local-time parsing), so no day can shift.
// The one exception is localIsoDate, which deliberately reads the user's local calendar
// to find "today"; the component layer calls it and passes the result in.

import { addDays, compareDates, parseIsoDate, type IsoDate } from './dates'
import { formatMonthDayYear } from './format'
import type { ScheduleEvent } from './schedule'

/** A calendar month; `month` is 1-12. */
export type YearMonth = { year: number; month: number }

/** A week row, Sunday first. `null` is a day outside the month. */
export type Week = (IsoDate | null)[]

export const WEEKDAYS = [
  { short: 'Sun', full: 'Sunday' },
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
  { short: 'Sat', full: 'Saturday' },
] as const

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

function toIsoDate(year: number, month: number, day: number): IsoDate {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`
}

/** The user's local calendar date for an instant: the one place local time is wanted. */
export function localIsoDate(now: Date): IsoDate {
  return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function monthOf(date: IsoDate): YearMonth {
  const { year, month } = parseIsoDate(date)
  return { year, month }
}

export function firstOfMonth({ year, month }: YearMonth): IsoDate {
  return toIsoDate(year, month, 1)
}

/** "YYYY-MM", e.g. for React keys. */
export function monthKey({ year, month }: YearMonth): string {
  return `${pad(year, 4)}-${pad(month, 2)}`
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth({ year, month }: YearMonth): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** Adds (or, if negative, subtracts) whole months. */
export function addMonths({ year, month }: YearMonth, months: number): YearMonth {
  if (!Number.isInteger(months)) throw new Error(`months must be an integer, got ${months}`)
  const index = year * 12 + (month - 1) + months
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 }
}

/** Negative if a is before b, 0 if the same month, positive if after. */
export function compareMonths(a: YearMonth, b: YearMonth): number {
  return Math.sign(a.year * 12 + a.month - (b.year * 12 + b.month))
}

export function isInMonth(date: IsoDate, ym: YearMonth): boolean {
  return compareMonths(monthOf(date), ym) === 0
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: IsoDate): number {
  const { year, month, day } = parseIsoDate(date)
  // setUTCFullYear avoids Date.UTC's mapping of years 0-99 to 1900-1999.
  const d = new Date(0)
  d.setUTCFullYear(year, month - 1, day)
  return d.getUTCDay()
}

/** "Thu, Apr 8, 2027" */
export function formatWeekdayDate(date: IsoDate): string {
  return `${WEEKDAYS[dayOfWeek(date)].short}, ${formatMonthDayYear(date)}`
}

/** The month as Sunday-first weeks, padded with nulls so every week has 7 cells. */
export function buildMonthWeeks(ym: YearMonth): Week[] {
  const cells: (IsoDate | null)[] = Array.from({ length: dayOfWeek(firstOfMonth(ym)) }, () => null)
  for (let day = 1; day <= daysInMonth(ym); day++) {
    cells.push(toIsoDate(ym.year, ym.month, day))
  }
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks: Week[] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

/** Events active on `date` (start <= date <= end), in input order. */
export function eventsOnDate(events: readonly ScheduleEvent[], date: IsoDate): ScheduleEvent[] {
  return events.filter((e) => compareDates(e.start, date) <= 0 && compareDates(date, e.end) <= 0)
}

/** The earliest start and the latest end, or undefined for no events. */
export function eventDateRange(
  events: readonly ScheduleEvent[],
): { first: IsoDate; last: IsoDate } | undefined {
  if (events.length === 0) return undefined
  let first = events[0].start
  let last = events[0].end
  for (const e of events) {
    if (compareDates(e.start, first) < 0) first = e.start
    if (compareDates(e.end, last) > 0) last = e.end
  }
  return { first, last }
}

/** The month of the earliest start and the month of the latest end, or undefined for no events. */
export function eventMonthRange(
  events: readonly ScheduleEvent[],
): { first: YearMonth; last: YearMonth } | undefined {
  const range = eventDateRange(events)
  return range && { first: monthOf(range.first), last: monthOf(range.last) }
}

/** Whether `ym` lies within the months that have events (inclusive). */
export function isMonthInRange(ym: YearMonth, events: readonly ScheduleEvent[]): boolean {
  const range = eventMonthRange(events)
  return (
    range !== undefined && compareMonths(range.first, ym) <= 0 && compareMonths(ym, range.last) <= 0
  )
}

/**
 * The month to show first: today's month if it lies between the month of the earliest
 * start and the month of the latest end, otherwise the month of the earliest start.
 * With no events, today's month.
 */
export function initialMonth(events: readonly ScheduleEvent[], today: IsoDate): YearMonth {
  const current = monthOf(today)
  const range = eventMonthRange(events)
  if (range === undefined || isMonthInRange(current, events)) return current
  return range.first
}

/**
 * The day that takes the grid's single tab stop when a month is shown:
 * today if it is in the month, else the first day in the month with events, else the 1st.
 */
export function defaultActiveDate(
  ym: YearMonth,
  events: readonly ScheduleEvent[],
  today: IsoDate,
): IsoDate {
  if (isInMonth(today, ym)) return today
  for (const week of buildMonthWeeks(ym)) {
    for (const date of week) {
      if (date !== null && eventsOnDate(events, date).length > 0) return date
    }
  }
  return firstOfMonth(ym)
}

const ARROW_OFFSETS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
}

/** The date an arrow key moves to from `date`, or undefined for any other key. */
export function arrowTarget(date: IsoDate, key: string): IsoDate | undefined {
  const offset = Object.hasOwn(ARROW_OFFSETS, key) ? ARROW_OFFSETS[key] : undefined
  return offset === undefined ? undefined : addDays(date, offset)
}
