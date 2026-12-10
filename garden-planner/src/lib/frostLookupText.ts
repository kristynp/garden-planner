// Plain-language text for the ZIP code frost date lookup on the Setup page.

import { formatLongDate } from './format'
import type { SeasonFrostDates } from './frostSeason'

/** Abbreviations in NOAA station names that read better left in capitals. */
const KEEP_UPPERCASE = new Set(['AP', 'AFB', 'NAS', 'NWS', 'WSO', 'WSFO', 'WFO', 'FAA', 'TV'])

/** Compass points, as in "BOULDER 2 SSW". ("NEW" is not one, so "NEW YORK" isn't kept.) */
const COMPASS_POINTS = new Set(
  ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'],
)

function formatWord(word: string): string {
  if (KEEP_UPPERCASE.has(word) || COMPASS_POINTS.has(word)) return word
  // Single letters are initials ("L M MARIN"); words with digits are codes or distances.
  if (word.length === 1 || /\d/.test(word)) return word
  // Capitalize each run of letters, so "DENVER-STAPLETON" -> "Denver-Stapleton".
  return word.toLowerCase().replace(/[a-z]+/g, (run) => run[0].toUpperCase() + run.slice(1))
}

/**
 * A NOAA station name made readable: "DENVER WATER DEPT, CO US" -> "Denver Water Dept, CO".
 * The trailing country code is dropped and the state code kept in capitals. A name that
 * already has lowercase letters is left as it is, apart from the country code.
 */
export function formatStationName(name: string): string {
  const comma = name.lastIndexOf(',')
  const place = (comma === -1 ? name : name.slice(0, comma)).trim()
  const region = comma === -1 ? '' : name.slice(comma + 1).trim().replace(/\s+US$/, '')
  const readablePlace = /[a-z]/.test(place)
    ? place
    : place.split(/\s+/).filter(Boolean).map(formatWord).join(' ')
  return region === '' ? readablePlace : `${readablePlace}, ${region}`
}

/** "2 miles", "1 mile", or "less than 1 mile" for 0 (distances are rounded). */
export function formatMiles(miles: number): string {
  if (miles < 1) return 'less than 1 mile'
  return miles === 1 ? '1 mile' : `${miles} miles`
}

/** "NOAA station Denver Water Dept, CO, 2 miles from your ZIP code" */
export function stationSource(station: { name: string; distanceMiles: number }): string {
  return `NOAA station ${formatStationName(station.name)}, ${formatMiles(station.distanceMiles)} from your ZIP code`
}

/**
 * What a successful lookup did, shown under the button and announced. `notice` (a fallback
 * to a saved lookup) comes first. Without a first frost from NOAA, says the field was left.
 */
export function lookupFilledMessage(
  dates: SeasonFrostDates,
  station: { name: string; distanceMiles: number },
  notice?: string,
): string {
  const filled =
    dates.firstFrost === undefined
      ? `last frost ${formatLongDate(dates.lastFrost)}`
      : `last frost ${formatLongDate(dates.lastFrost)} and first frost ${formatLongDate(dates.firstFrost)}`
  let message = `Filled in ${filled} from ${stationSource(station)}.`
  if (dates.firstFrost === undefined) {
    message += ' That station has no typical first fall frost date, so the first frost field was not changed.'
  }
  return notice ? `${notice} ${message}` : message
}
