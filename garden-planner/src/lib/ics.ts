// Builds an RFC 5545 calendar file (.ics) from schedule events.
// Each event is a one-day, all-day event on the day its window opens, with a 9:30 reminder.

import { addDays, parseIsoDate, type IsoDate } from './dates'
import { eventLabel, eventTips } from './agenda'
import type { PlantCatalog } from './catalog'
import { EVENT_LABELS, formatDateRange } from './format'
import type { ScheduleEvent } from './schedule'
import { taskKey } from './tasks'

export type IcsOptions = {
  /** When the file is generated; becomes each event's DTSTAMP (in UTC). */
  now: Date
}

const CRLF = '\r\n'
const MAX_LINE_OCTETS = 75
const encoder = new TextEncoder()

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

/** "20270324" for "2027-03-24". */
export function icsDate(date: IsoDate): string {
  const { year, month, day } = parseIsoDate(date)
  return `${pad(year, 4)}${pad(month, 2)}${pad(day, 2)}`
}

/** UTC timestamp, e.g. "20261204T153000Z". */
export function icsTimestamp(instant: Date): string {
  if (Number.isNaN(instant.getTime())) throw new Error('Invalid timestamp')
  return (
    `${pad(instant.getUTCFullYear(), 4)}${pad(instant.getUTCMonth() + 1, 2)}${pad(instant.getUTCDate(), 2)}` +
    `T${pad(instant.getUTCHours(), 2)}${pad(instant.getUTCMinutes(), 2)}${pad(instant.getUTCSeconds(), 2)}Z`
  )
}

/** Escapes a TEXT value: backslash, semicolon, comma and newlines (RFC 5545 3.3.11). */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/**
 * Folds a content line into chunks of at most 75 UTF-8 octets (RFC 5545 3.1).
 * Continuation lines start with a single space, which counts toward their 75.
 * Splits only between code points, so a multi-byte character is never cut.
 */
export function foldLine(line: string): string {
  const parts: string[] = []
  let current = ''
  let octets = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (octets + size > MAX_LINE_OCTETS) {
      parts.push(current)
      current = ' '
      octets = 1
    }
    current += char
    octets += size
  }
  parts.push(current)
  return parts.join(CRLF)
}

/**
 * "Tomato: Start seeds indoors", "Lilac: Prune – perennial care", or "Fertilize garden" for
 * a task not tied to a plant (see eventLabel). The care tag is in the summary, so a phone
 * calendar shows it without opening the event.
 */
function eventSummary(event: ScheduleEvent, catalog: PlantCatalog): string {
  const label = eventLabel(event, catalog)
  return event.kind === 'perennialCare'
    ? `${label} – ${EVENT_LABELS[event.kind].toLowerCase()}`
    : label
}

/** "Mar 24 – Apr 7, 2027", or "Mar 24, 2027"; ranges across a year end already name both years. */
function windowInWords(event: ScheduleEvent): string {
  const range = formatDateRange(event.start, event.end)
  const startYear = parseIsoDate(event.start).year
  return parseIsoDate(event.end).year === startYear ? `${range}, ${startYear}` : range
}

/**
 * The window (a fertilize task's date), then the task's tips: a plant's notes, a care task's
 * detail and its perennial's notes, or a fertilize task's tips (see eventTips).
 */
function eventDescription(event: ScheduleEvent, catalog: PlantCatalog): string {
  const lines = [`${event.kind === 'fertilize' ? 'Date' : 'Window'}: ${windowInWords(event)}`]
  const tips = eventTips(event, catalog)
  if (tips) lines.push(tips)
  return lines.join('\n')
}

/**
 * Stable per plant (or perennial), step and start year, but not the exact dates, so re-importing after a
 * frost-date change updates the event instead of adding a copy. A start that moves across
 * a year boundary gets a new UID (and so a new event). A fertilize task's UID is its date.
 * Built from the same key as the done state, so both follow a task the same way.
 */
export function eventUid(event: ScheduleEvent): string {
  return `${taskKey(event)}@garden-planner`
}

/**
 * A single all-day event on the day the window opens (the full window is in the
 * description), so a phone calendar shows one entry instead of a multi-week bar.
 */
function eventLines(event: ScheduleEvent, catalog: PlantCatalog, stamp: string): string[] {
  const summary = eventSummary(event, catalog)
  return [
    'BEGIN:VEVENT',
    `UID:${eventUid(event)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(event.start)}`,
    // DTEND is exclusive for all-day events: the day after the start makes a one-day event.
    `DTEND;VALUE=DATE:${icsDate(addDays(event.start, 1))}`,
    `SUMMARY:${escapeText(summary)}`,
    `DESCRIPTION:${escapeText(eventDescription(event, catalog))}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(summary)}`,
    // 9:30 on the start day, relative to the all-day start (midnight local time).
    'TRIGGER:PT9H30M',
    'END:VALARM',
    'END:VEVENT',
  ]
}

/**
 * An RFC 5545 VCALENDAR with one all-day VEVENT per schedule event, CRLF line endings.
 * Plants are named and described from `catalog` (built-in plants and the user's own).
 */
export function buildIcs(
  events: readonly ScheduleEvent[],
  catalog: PlantCatalog,
  { now }: IcsOptions,
): string {
  const stamp = icsTimestamp(now)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Garden Planner//EN',
    'CALSCALE:GREGORIAN',
    // Common in files meant for importing (not an invitation that expects replies).
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Garden planner',
    ...events.flatMap((event) => eventLines(event, catalog, stamp)),
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join(CRLF) + CRLF
}

/** "garden-planner-2027.ics", named for the year of the earliest event. */
export function icsFileName(events: readonly ScheduleEvent[]): string {
  if (events.length === 0) throw new Error('No events to name the file after')
  const earliest = Math.min(...events.map((e) => parseIsoDate(e.start).year))
  return `garden-planner-${earliest}.ics`
}
