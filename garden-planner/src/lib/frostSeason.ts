// Which year to put a ZIP lookup's frost dates in. NOAA's normals are a month and day with
// no year, so the app picks the year. Calendar-date math only (no time zones).

import { compareDates, isValidIsoDate, type IsoDate } from './dates'
import { monthDayToIsoDate, type MonthDay } from './noaa'

/** The frost dates as they go into the frost date fields. */
export type SeasonFrostDates = { lastFrost: IsoDate; firstFrost?: IsoDate }

/**
 * The year for a looked-up last frost: the year of the last frost date already entered, if
 * there is one. Otherwise the next upcoming last frost: this year if `today` is on or before
 * the month/day (February 29 counts as February 28 in other years), else next year.
 */
export function frostSeasonYear(
  enteredLastFrost: string | undefined,
  lastFrost: MonthDay,
  today: IsoDate,
): string {
  if (enteredLastFrost !== undefined && isValidIsoDate(enteredLastFrost)) {
    return enteredLastFrost.slice(0, 4)
  }
  const thisYear = today.slice(0, 4)
  if (compareDates(today, monthDayToIsoDate(lastFrost, thisYear)) <= 0) return thisYear
  return String(Number(thisYear) + 1).padStart(4, '0')
}

/**
 * A station's month/day normals as dates in the season chosen by frostSeasonYear. The first
 * frost goes in the same year as the last frost.
 */
export function seasonFrostDates(
  normals: { lastFrost: MonthDay; firstFrost?: MonthDay },
  enteredLastFrost: string | undefined,
  today: IsoDate,
): SeasonFrostDates {
  const year = frostSeasonYear(enteredLastFrost, normals.lastFrost, today)
  const dates: SeasonFrostDates = { lastFrost: monthDayToIsoDate(normals.lastFrost, year) }
  if (normals.firstFrost) dates.firstFrost = monthDayToIsoDate(normals.firstFrost, year)
  return dates
}
