// NOAA NCEI 1991-2020 climate normals: building request URLs, reading the responses, and
// choosing the nearest temperature station. Pure functions only; lib/frostLookup does the
// fetching. Only coordinates (a bounding box) and station ids are ever sent to NOAA.
//
// The frost dates are the 30% probability ones: in 30% of years the last 32°F night of
// spring comes later than the date (PRBLST), or the first one of fall comes earlier (PRBFST).

import type { IsoDate } from './dates'
import type { LatLon } from './zip'

export const NORMALS_DATASET = 'normals-annualseasonal-1991-2020'
export const LAST_FROST_TYPE = 'ANN-TMIN-PRBLST-T32FP30'
export const FIRST_FROST_TYPE = 'ANN-TMIN-PRBFST-T32FP30'

const SEARCH_ENDPOINT = 'https://www.ncei.noaa.gov/access/services/search/v1/data'
const DATA_ENDPOINT = 'https://www.ncei.noaa.gov/access/services/data/v1'

/** The most stations one search returns. */
export const SEARCH_LIMIT = 50

/**
 * Half the width, in degrees, of each box searched for stations, smallest first. The search
 * response is large (roughly 170 KB per station), so a small box is tried first and only
 * widened when it has no stations. 2° of latitude is about 140 miles.
 */
export const SEARCH_HALF_WIDTHS = [0.25, 0.5, 1, 2] as const

export type BoundingBox = { north: number; west: number; south: number; east: number }

/** A NOAA weather station from a search. */
export type Station = { id: string; name: string; lat: number; lon: number }

/** A month and day as NOAA writes it, "MM/DD", such as "05/08". */
export type MonthDay = string

/** A station's frost normals. Either may be missing (NOAA has no value for it). */
export type StationNormals = { lastFrost?: MonthDay; firstFrost?: MonthDay }

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** A box reaching `halfWidth` degrees north, south, east and west of `center`. */
export function boxAround(center: LatLon, halfWidth: number): BoundingBox {
  return {
    north: round3(clamp(center.lat + halfWidth, -90, 90)),
    west: round3(clamp(center.lon - halfWidth, -180, 180)),
    south: round3(clamp(center.lat - halfWidth, -90, 90)),
    east: round3(clamp(center.lon + halfWidth, -180, 180)),
  }
}

/** The search for temperature stations (those with a last frost normal) inside `box`. */
export function stationSearchUrl(box: BoundingBox): string {
  const params = new URLSearchParams({
    dataset: NORMALS_DATASET,
    bbox: [box.north, box.west, box.south, box.east].join(','),
    dataTypes: LAST_FROST_TYPE,
    limit: String(SEARCH_LIMIT),
  })
  return `${SEARCH_ENDPOINT}?${params.toString()}`
}

/** The request for the last and first frost normals of the given stations. */
export function normalsUrl(stationIds: readonly string[]): string {
  const params = new URLSearchParams({
    dataset: NORMALS_DATASET,
    stations: stationIds.join(','),
    dataTypes: [LAST_FROST_TYPE, FIRST_FROST_TYPE].join(','),
    format: 'json',
  })
  return `${DATA_ENDPOINT}?${params.toString()}`
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** NOAA station ids are short and alphanumeric, such as "USW00023062". */
const STATION_ID_PATTERN = /^[A-Z0-9]{1,20}$/
/** Station names are cut to this length; real ones are far shorter. */
export const MAX_STATION_NAME_LENGTH = 100

export function isStationId(value: unknown): value is string {
  return typeof value === 'string' && STATION_ID_PATTERN.test(value)
}

/** A search result's station, or undefined if it lacks an id, name or valid location. */
function stationFromResult(result: unknown): Station | undefined {
  if (!isRecord(result) || !Array.isArray(result.stations)) return undefined
  const info: unknown = result.stations[0]
  if (!isRecord(info) || !isStationId(info.id) || typeof info.name !== 'string') return undefined
  // GeoJSON order: [longitude, latitude].
  const coordinates = isRecord(result.location) ? result.location.coordinates : undefined
  if (!Array.isArray(coordinates)) return undefined
  const [lon, lat]: unknown[] = coordinates
  if (typeof lat !== 'number' || typeof lon !== 'number') return undefined
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return undefined
  }
  const name = info.name.trim().slice(0, MAX_STATION_NAME_LENGTH)
  return { id: info.id, name: name === '' ? info.id : name, lat, lon }
}

/**
 * The stations in a search response, without duplicates; results missing an id, name or
 * location are skipped. Undefined if the response isn't a search response at all.
 */
export function parseStationSearch(json: unknown): Station[] | undefined {
  if (!isRecord(json) || !Array.isArray(json.results)) return undefined
  const stations = new Map<string, Station>()
  for (const result of json.results) {
    const station = stationFromResult(result)
    if (station && !stations.has(station.id)) stations.set(station.id, station)
  }
  return [...stations.values()]
}

const MONTH_DAY_PATTERN = /^(\d{2})\/(\d{2})$/
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/**
 * A NOAA month/day value such as "   05/08", trimmed to "05/08". Undefined for anything
 * else, including NOAA's missing-value sentinels (" -9999.0", used where frost is too rare
 * to have a date, and similar), blanks, and impossible days. February 29 is allowed.
 */
export function parseMonthDay(value: unknown): MonthDay | undefined {
  if (typeof value !== 'string') return undefined
  const match = MONTH_DAY_PATTERN.exec(value.trim())
  if (!match) return undefined
  const month = Number(match[1])
  const day = Number(match[2])
  if (month < 1 || month > 12 || day < 1 || day > DAYS_IN_MONTH[month - 1]) return undefined
  return `${match[1]}/${match[2]}`
}

/**
 * Frost normals by station id from a data response. Stations NOAA left out are simply
 * absent. Undefined if the response isn't a list of station rows at all.
 */
export function parseNormals(json: unknown): Map<string, StationNormals> | undefined {
  if (!Array.isArray(json)) return undefined
  const normals = new Map<string, StationNormals>()
  for (const row of json) {
    if (!isRecord(row) || !isStationId(row.STATION)) continue
    const values: StationNormals = {}
    const lastFrost = parseMonthDay(row[LAST_FROST_TYPE])
    const firstFrost = parseMonthDay(row[FIRST_FROST_TYPE])
    if (lastFrost) values.lastFrost = lastFrost
    if (firstFrost) values.firstFrost = firstFrost
    normals.set(row.STATION, values)
  }
  return normals
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

/**
 * A month/day placed in a 4-digit year: "05/08" in "2027" is "2027-05-08". The normals have
 * no year, so "02/29" in a year that isn't a leap year becomes February 28.
 */
export function monthDayToIsoDate(monthDay: MonthDay, year: string): IsoDate {
  const [month, day] = monthDay.split('/')
  if (month === '02' && day === '29' && !isLeapYear(Number(year))) return `${year}-02-28`
  return `${year}-${month}-${day}`
}

const EARTH_RADIUS_MILES = 3958.8

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180
}

/** The great-circle (haversine) distance between two points, in miles. */
export function distanceMiles(a: LatLon, b: LatLon): number {
  const dLat = radians(b.lat - a.lat)
  const dLon = radians(b.lon - a.lon)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)))
}

export type NearestStation = {
  station: Station
  distanceMiles: number
  lastFrost: MonthDay
  firstFrost?: MonthDay
}

/**
 * The station nearest `center` that has a last frost value, with its normals. Stations
 * without one (or that NOAA left out of the data) are skipped. Ties keep the earlier station.
 */
export function pickNearestStation(
  center: LatLon,
  stations: readonly Station[],
  normals: ReadonlyMap<string, StationNormals>,
): NearestStation | undefined {
  let best: NearestStation | undefined
  for (const station of stations) {
    const values = normals.get(station.id)
    if (!values?.lastFrost) continue
    const distance = distanceMiles(center, station)
    if (best && distance >= best.distanceMiles) continue
    best = { station, distanceMiles: distance, lastFrost: values.lastFrost }
    if (values.firstFrost) best.firstFrost = values.firstFrost
  }
  return best
}
