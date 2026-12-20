// Plain-language formatting for calendar dates and schedule events.
// Works from the IsoDate parts only (never `new Date(string)` or local time),
// so no date can shift by a day in any time zone.

import { parseIsoDate, type IsoDate } from './dates'
import { CARE_ACTION_LABELS } from './perennials'
import type { EventKind, ScheduleEvent } from './schedule'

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

/** "March 24, 2027" */
export function formatLongDate(date: IsoDate): string {
  const { year, month, day } = parseIsoDate(date)
  return `${monthName(month)} ${day}, ${year}`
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
  fallStartIndoors: 'Start seeds indoors for fall crop',
  fallHardenOff: 'Begin hardening off fall crop',
  fallTransplant: 'Transplant fall crop outdoors',
  fallDirectSow: 'Sow fall crop outdoors',
  // The tag shown with each care task; the task itself is named by its title.
  perennialCare: 'Perennial care',
  fertilize: 'Fertilize garden',
}

/** One or two words for the compact calendar chips; the full label is in EVENT_LABELS. */
export const SHORT_EVENT_LABELS: Record<EventKind, string> = {
  startIndoors: 'Start',
  hardenOff: 'Harden',
  transplant: 'Plant out',
  directSow: 'Sow',
  fallPlant: 'Fall plant',
  fallStartIndoors: 'Fall start',
  fallHardenOff: 'Fall harden',
  fallTransplant: 'Fall set out',
  fallDirectSow: 'Fall sow',
  // Not shown on chips: a care chip names its action instead (see chipStep).
  perennialCare: 'Care',
  fertilize: 'Fertilize',
}

/** A chip's step: the short label, or a care task's action ("Prune", "Cut back"). */
export function chipStep(event: ScheduleEvent): string {
  return event.kind === 'perennialCare'
    ? CARE_ACTION_LABELS[event.action]
    : SHORT_EVENT_LABELS[event.kind]
}

/**
 * The step whose chip colour a kind uses. A fall crop's steps reuse the matching spring
 * step's colour; every chip names its step in text, so colour is never the only cue.
 */
export const CHIP_COLOR_KIND: Record<EventKind, EventKind> = {
  startIndoors: 'startIndoors',
  hardenOff: 'hardenOff',
  transplant: 'transplant',
  directSow: 'directSow',
  fallPlant: 'fallPlant',
  fallStartIndoors: 'startIndoors',
  fallHardenOff: 'hardenOff',
  fallTransplant: 'transplant',
  fallDirectSow: 'directSow',
  perennialCare: 'perennialCare',
  fertilize: 'fertilize',
}
