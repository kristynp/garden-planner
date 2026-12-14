// Garden-wide liquid-fertilizing reminders: one repeating "Fertilize garden" task, not one
// per plant, from the last spring frost until a stop date, every few weeks. Frost dates
// are used exactly as entered.

import { addWeeks, assertIsoDate, compareDates, parseIsoDate, type IsoDate } from './dates'
import type { Plant } from './plants'
import type { FertilizeEvent, Settings } from './schedule'

export type FertilizeSettings = {
  /** Whether to show fertilizing reminders at all. */
  enabled: boolean
  /** Weeks between reminders, a whole number from MIN_FERTILIZE_WEEKS to MAX_FERTILIZE_WEEKS. */
  everyWeeks: number
}

export const MIN_FERTILIZE_WEEKS = 1
export const MAX_FERTILIZE_WEEKS = 8

export function defaultFertilizeSettings(): FertilizeSettings {
  return { enabled: true, everyWeeks: 2 }
}

/** Reminders stop this many weeks before the first fall frost, so late growth can harden. */
const STOP_WEEKS_BEFORE_FIRST_FROST = 6

export function isValidFertilizeWeeks(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_FERTILIZE_WEEKS &&
    value <= MAX_FERTILIZE_WEEKS
  )
}

/** The weeks typed in the settings field, or undefined unless it is a whole number from 1 to 8. */
export function parseFertilizeWeeks(text: string): number | undefined {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return undefined
  const weeks = Number(trimmed)
  return isValidFertilizeWeeks(weeks) ? weeks : undefined
}

export const FERTILIZE_WEEKS_ERROR = `Enter a whole number of weeks from ${MIN_FERTILIZE_WEEKS} to ${MAX_FERTILIZE_WEEKS}.`

/**
 * The last day a reminder may fall on: 6 weeks before the first fall frost if one is set,
 * otherwise August 31 of the last frost's year.
 */
export function fertilizeStopDate(lastFrost: IsoDate, firstFrost?: IsoDate): IsoDate {
  if (firstFrost !== undefined) return addWeeks(firstFrost, -STOP_WEEKS_BEFORE_FIRST_FROST)
  const year = String(parseIsoDate(lastFrost).year).padStart(4, '0')
  return `${year}-08-31`
}

/**
 * Reminder dates: the last spring frost, then every `everyWeeks` weeks, up to and including
 * the stop date. None if the stop date is before the last frost.
 */
export function fertilizeDates(
  lastFrost: IsoDate,
  firstFrost: IsoDate | undefined,
  everyWeeks: number,
): IsoDate[] {
  assertIsoDate(lastFrost)
  if (firstFrost !== undefined) assertIsoDate(firstFrost)
  if (!isValidFertilizeWeeks(everyWeeks)) {
    throw new Error(
      `everyWeeks must be a whole number from ${MIN_FERTILIZE_WEEKS} to ${MAX_FERTILIZE_WEEKS}, got ${everyWeeks}`,
    )
  }
  const stop = fertilizeStopDate(lastFrost, firstFrost)
  const dates: IsoDate[] = []
  for (let date = lastFrost; compareDates(date, stop) <= 0; date = addWeeks(date, everyWeeks)) {
    dates.push(date)
  }
  return dates
}

/** Display names of the plants at one feeding level, alphabetical. */
function namesAt(plants: readonly Plant[], level: Plant['feeding']): string[] {
  return plants
    .filter((p) => p.feeding === level)
    .map((p) => p.name)
    .sort((a, b) => a.localeCompare(b, 'en'))
}

/**
 * Tips for the fertilize task, naming the garden's heavy and light feeders (moderate ones
 * aren't listed). A sentence is left out when no plant fits it.
 */
export function fertilizeTips(plants: readonly Plant[]): string {
  const sentences = ['Mix liquid feed at half strength unless the label says otherwise.']
  const heavy = namesAt(plants, 'heavy')
  if (heavy.length > 0) sentences.push(`Heavy feeders, give these the most: ${heavy.join(', ')}.`)
  const light = namesAt(plants, 'light')
  if (light.length > 0) sentences.push(`Go light or skip: ${light.join(', ')}.`)
  return sentences.join(' ')
}

/**
 * The garden's fertilize tasks, one per reminder date, each with tips for `plants` (the
 * plants in the garden). None when reminders are off or the garden has no plants.
 */
export function fertilizeEvents(
  settings: Settings,
  fertilize: FertilizeSettings,
  plants: readonly Plant[],
): FertilizeEvent[] {
  if (!fertilize.enabled || plants.length === 0) return []
  const tips = fertilizeTips(plants)
  return fertilizeDates(settings.lastFrost, settings.firstFrost, fertilize.everyWeeks).map(
    (date) => ({ kind: 'fertilize', start: date, end: date, tips }),
  )
}
