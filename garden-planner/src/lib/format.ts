// Plain-language formatting for calendar dates and schedule events.
// Works from the IsoDate parts only (never `new Date(string)` or local time),
// so no date can shift by a day in any time zone.

import { addDays, parseIsoDate, type IsoDate } from './dates'
import type { EventKind } from './schedule'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

function monthName(month: number): string {
  return MONTHS[month - 1]
}

function shortMonthName(month: number): string {
  return monthName(month).slice(0, 3)
}

/** "Mar 24" */
export function formatMonthDay(date: IsoDate): string {
  const { month, day } = parseIsoDate(date)
  return `${shortMonthName(month)} ${day}`
}

/** "Mar 24, 2027" */
export function formatMonthDayYear(date: IsoDate): string {
  return `${formatMonthDay(date)}, ${parseIsoDate(date).year}`
}

/** "March 2027" */
export function formatMonthYear(date: IsoDate): string {
  const { year, month } = parseIsoDate(date)
  return `${monthName(month)} ${year}`
}

/**
 * "Mar 24 – Apr 7", or "Mar 24" when start equals end.
 * Years are added to both ends only when the range crosses into a new year.
 */
export function formatDateRange(start: IsoDate, end: IsoDate): string {
  if (start === end) return formatMonthDay(start)
  if (parseIsoDate(start).year !== parseIsoDate(end).year) {
    return `${formatMonthDayYear(start)} – ${formatMonthDayYear(end)}`
  }
  return `${formatMonthDay(start)} – ${formatMonthDay(end)}`
}

export const EVENT_LABELS: Record<EventKind, string> = {
  startIndoors: 'Start seeds indoors',
  hardenOff: 'Begin hardening off',
  transplant: 'Transplant outdoors',
  directSow: 'Direct sow outdoors',
  fallPlant: 'Plant in fall',
}

/** One or two words for the compact calendar chips; the full label is in EVENT_LABELS. */
export const SHORT_EVENT_LABELS: Record<EventKind, string> = {
  startIndoors: 'Start',
  hardenOff: 'Harden',
  transplant: 'Plant out',
  directSow: 'Sow',
  fallPlant: 'Fall plant',
}

function bufferPhrase(enteredText: string, sign: '+' | '−', bufferDays: number): string {
  if (bufferDays === 0) return `${enteredText}, no safety buffer`
  return `${enteredText} ${sign} ${bufferDays}-day safety buffer`
}

/** Formats the buffered date, adding the year if the buffer moved it into another year. */
function formatBuffered(entered: IsoDate, buffered: IsoDate): { entered: string; buffered: string } {
  if (parseIsoDate(entered).year !== parseIsoDate(buffered).year) {
    return { entered: formatMonthDayYear(entered), buffered: formatMonthDayYear(buffered) }
  }
  return { entered: formatMonthDay(entered), buffered: formatMonthDay(buffered) }
}

/**
 * "Planning as if last frost is May 19 (May 5 + 14-day safety buffer)".
 * The buffer moves the last spring frost later, matching effectiveLastFrost.
 */
export function describeBufferedLastFrost(lastFrost: IsoDate, bufferDays: number): string {
  const text = formatBuffered(lastFrost, addDays(lastFrost, bufferDays))
  return `Planning as if last frost is ${text.buffered} (${bufferPhrase(text.entered, '+', bufferDays)})`
}

/**
 * "Planning as if first fall frost is Sep 23 (Oct 7 − 14-day safety buffer)".
 * The buffer moves the first fall frost earlier, matching effectiveFirstFrost.
 */
export function describeBufferedFirstFrost(firstFrost: IsoDate, bufferDays: number): string {
  const text = formatBuffered(firstFrost, addDays(firstFrost, -bufferDays))
  return `Planning as if first fall frost is ${text.buffered} (${bufferPhrase(text.entered, '−', bufferDays)})`
}
