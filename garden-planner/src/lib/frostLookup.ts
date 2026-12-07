// Looking up typical frost dates for a U.S. ZIP code: ZIP -> location (bundled Census list,
// in the browser) -> nearest NOAA temperature station -> its 1991-2020 frost normals.
// `fetch` and the ZIP list loader are passed in, so this is testable without a network.
// Errors are returned as values with plain-language messages, never thrown.

import { addDays, compareDates, isValidIsoDate, type IsoDate } from './dates'
import {
  boxAround,
  isRecord,
  isStationId,
  MAX_STATION_NAME_LENGTH,
  monthDayToIsoDate,
  normalsUrl,
  parseMonthDay,
  parseNormals,
  parseStationSearch,
  pickNearestStation,
  SEARCH_HALF_WIDTHS,
  stationSearchUrl,
  type MonthDay,
  type NearestStation,
} from './noaa'
import { findCentroid, loadZipCentroids, normalizeZip, type LatLon, type ZipCentroids } from './zip'

/** The part of `fetch` the lookup uses; the browser's `fetch` fits. */
export type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** A NOAA request that takes longer than this is cancelled and counts as a network failure. */
export const REQUEST_TIMEOUT_MS = 15_000

/** The station a lookup used and its normals as NOAA gave them (month/day, no year). */
export type StationFrostNormals = {
  id: string
  name: string
  /** Great-circle distance from the ZIP code's location, rounded to whole miles. */
  distanceMiles: number
  lastFrost: MonthDay
  firstFrost?: MonthDay
}

/** A saved lookup, so the same ZIP isn't looked up again for a year. */
export type FrostLookupCache = {
  zip: string
  /** The day the normals were fetched from NOAA. */
  fetchedOn: IsoDate
  station: StationFrostNormals
}

/**
 * Where the dates came from: NOAA just now; the saved lookup for this ZIP (still fresh); or
 * the saved lookup because NOAA couldn't be reached.
 */
export type FrostLookupSource = 'noaa' | 'cache' | 'cacheAfterError'

export type FrostLookupSuccess = {
  ok: true
  lastFrost: IsoDate
  /** Missing when NOAA has no first fall frost value for the station. */
  firstFrost?: IsoDate
  station: StationFrostNormals
  source: FrostLookupSource
  /** A note to show the user, set when falling back to a saved lookup. */
  notice?: string
  /** The entry to save (unchanged when the dates came from the cache). */
  cache: FrostLookupCache
}

/** `invalidRequest` means the app passed a bad `today` or `seasonYear`: a bug, not user error. */
export type FrostLookupErrorReason =
  | 'invalidZip'
  | 'zipNotFound'
  | 'noStation'
  | 'noFrostData'
  | 'network'
  | 'invalidRequest'

export type FrostLookupError = { ok: false; reason: FrostLookupErrorReason; message: string }

export type FrostLookupResult = FrostLookupSuccess | FrostLookupError

export const FROST_LOOKUP_ERRORS: Record<FrostLookupErrorReason, string> = {
  invalidZip: 'Enter a 5-digit U.S. ZIP code, such as 80202.',
  zipNotFound:
    'We couldn’t find that ZIP code. Some ZIP codes, such as PO Box–only ones, aren’t in the Census list. Try a nearby ZIP code, or enter your frost dates yourself.',
  noStation:
    'No NOAA weather station with frost dates was found within about 140 miles of that ZIP code. Enter your frost dates yourself.',
  noFrostData:
    'The NOAA weather stations nearest that ZIP code have no typical spring frost date, so frost may be rare there. Enter your frost dates yourself if you need them.',
  network:
    'Couldn’t get frost dates from NOAA. Check your connection and try again, or enter your frost dates yourself.',
  invalidRequest:
    'Something went wrong in Garden planner, so frost dates couldn’t be looked up. Enter your frost dates yourself.',
}

export const CACHE_FALLBACK_NOTICE =
  'Couldn’t reach NOAA, so these dates are from your last lookup for this ZIP code.'

/** A saved lookup is used for this many days before NOAA is asked again. */
export const CACHE_MAX_AGE_DAYS = 365

function failure(reason: FrostLookupErrorReason): FrostLookupError {
  return { ok: false, reason, message: FROST_LOOKUP_ERRORS[reason] }
}

/**
 * Whether a saved lookup should not be reused for `zip` today: it is for a different ZIP,
 * was fetched more than CACHE_MAX_AGE_DAYS ago, or is dated in the future (a wrong clock).
 */
export function isFrostCacheStale(cache: FrostLookupCache, zip: string, today: IsoDate): boolean {
  if (cache.zip !== zip) return true
  if (compareDates(cache.fetchedOn, today) > 0) return true
  return compareDates(today, addDays(cache.fetchedOn, CACHE_MAX_AGE_DAYS)) > 0
}

/** Farther than any station the widest search box could return. */
const MAX_DISTANCE_MILES = 1000

/** A saved lookup read back from storage, or undefined if any part of it is invalid. */
export function sanitizeFrostCache(raw: unknown): FrostLookupCache | undefined {
  if (!isRecord(raw) || !isRecord(raw.station)) return undefined
  const { zip, fetchedOn, station } = raw
  if (typeof zip !== 'string' || normalizeZip(zip) !== zip) return undefined
  if (!isValidIsoDate(fetchedOn)) return undefined
  const lastFrost = parseMonthDay(station.lastFrost)
  const distance = station.distanceMiles
  if (
    !isStationId(station.id) ||
    typeof station.name !== 'string' ||
    lastFrost === undefined ||
    typeof distance !== 'number' ||
    !Number.isInteger(distance) ||
    distance < 0 ||
    distance > MAX_DISTANCE_MILES
  ) {
    return undefined
  }
  const clean: StationFrostNormals = {
    id: station.id,
    name: station.name.slice(0, MAX_STATION_NAME_LENGTH),
    distanceMiles: distance,
    lastFrost,
  }
  // A bad first frost only drops that value: it is optional.
  const firstFrost = parseMonthDay(station.firstFrost)
  if (firstFrost) clean.firstFrost = firstFrost
  return { zip, fetchedOn, station: clean }
}

function success(
  cache: FrostLookupCache,
  seasonYear: string,
  source: FrostLookupSource,
): FrostLookupSuccess {
  const { station } = cache
  const result: FrostLookupSuccess = {
    ok: true,
    lastFrost: monthDayToIsoDate(station.lastFrost, seasonYear),
    station,
    source,
    cache,
  }
  if (station.firstFrost) result.firstFrost = monthDayToIsoDate(station.firstFrost, seasonYear)
  if (source === 'cacheAfterError') result.notice = CACHE_FALLBACK_NOTICE
  return result
}

function toStationFrostNormals(nearest: NearestStation): StationFrostNormals {
  const result: StationFrostNormals = {
    id: nearest.station.id,
    name: nearest.station.name,
    distanceMiles: Math.round(nearest.distanceMiles),
    lastFrost: nearest.lastFrost,
  }
  if (nearest.firstFrost) result.firstFrost = nearest.firstFrost
  return result
}

/**
 * The JSON body of a successful response. Throws if NOAA can't be reached, says no, or takes
 * longer than `timeoutMs` (the request is then aborted). The timeout is enforced here, not
 * only through the signal, so a fetch that ignores the signal can't hang the lookup.
 */
async function fetchJson(fetchFn: FetchLike, url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error(`NOAA request timed out: ${url}`))
    }, timeoutMs)
  })
  const request = (async () => {
    const response = await fetchFn(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`NOAA request failed: ${url}`)
    return response.json()
  })()
  try {
    return await Promise.race([request, timeout])
  } finally {
    clearTimeout(timer)
  }
}

type StationSearch = { kind: 'found'; nearest: NearestStation } | { kind: 'noStation' | 'noFrostData' }

/**
 * Searches ever wider boxes around `center` until one has stations, then picks the nearest
 * with a last frost value. Once a box has stations it stops widening even if none of them
 * has a value: frost is then rare nearby (as in the Florida Keys), and a station far away
 * would give misleading dates.
 *
 * The boxes are square in degrees, so "nearest" means nearest among the stations in the
 * first box that has any: a slightly nearer station just outside that box's edge (beyond
 * the half width, but closer than a station in a corner) can be missed. That is accepted to
 * keep the large search responses small.
 */
async function searchStations(
  fetchFn: FetchLike,
  center: LatLon,
  timeoutMs: number,
): Promise<StationSearch> {
  for (const halfWidth of SEARCH_HALF_WIDTHS) {
    const stations = parseStationSearch(
      await fetchJson(fetchFn, stationSearchUrl(boxAround(center, halfWidth)), timeoutMs),
    )
    if (!stations) throw new Error('Unexpected station search response')
    if (stations.length === 0) continue

    const ids = stations.map((s) => s.id)
    const normals = parseNormals(await fetchJson(fetchFn, normalsUrl(ids), timeoutMs))
    if (!normals) throw new Error('Unexpected normals response')
    const nearest = pickNearestStation(center, stations, normals)
    return nearest ? { kind: 'found', nearest } : { kind: 'noFrostData' }
  }
  return { kind: 'noStation' }
}

export type FrostLookupOptions = {
  /** The ZIP code as typed; surrounding spaces are ignored. */
  zip: string
  /** The 4-digit year to put the month/day normals in (see notes' currentSeasonYear). */
  seasonYear: string
  today: IsoDate
  fetch: FetchLike
  /** The saved lookup, if any. */
  cached?: FrostLookupCache
  /** Injected in tests; defaults to loading the bundled ZIP list. */
  loadCentroids?: () => Promise<ZipCentroids>
  /** How long each NOAA request may take; defaults to REQUEST_TIMEOUT_MS. */
  timeoutMs?: number
}

const SEASON_YEAR_PATTERN = /^\d{4}$/

/**
 * Typical last spring and first fall frost dates for a ZIP code, from the nearest NOAA
 * station's 1991-2020 normals (30% probability), placed in `seasonYear`. Uses a fresh saved
 * lookup for the same ZIP instead of asking NOAA; falls back to any saved lookup for the
 * same ZIP if NOAA can't be reached. Never throws: an invalid `today` or `seasonYear` (a
 * bug in the caller) gives an `invalidRequest` error.
 */
export async function lookupFrostDates(options: FrostLookupOptions): Promise<FrostLookupResult> {
  const { seasonYear, today, cached, timeoutMs = REQUEST_TIMEOUT_MS } = options
  if (!isValidIsoDate(today) || !SEASON_YEAR_PATTERN.test(seasonYear)) {
    return failure('invalidRequest')
  }
  const zip = normalizeZip(options.zip)
  if (zip === undefined) return failure('invalidZip')

  if (cached && !isFrostCacheStale(cached, zip, today)) return success(cached, seasonYear, 'cache')

  try {
    const centroids = await (options.loadCentroids ?? loadZipCentroids)()
    const center = findCentroid(centroids, zip)
    if (!center) return failure('zipNotFound')

    const found = await searchStations(options.fetch, center, timeoutMs)
    if (found.kind !== 'found') return failure(found.kind)
    const cache: FrostLookupCache = {
      zip,
      fetchedOn: today,
      station: toStationFrostNormals(found.nearest),
    }
    return success(cache, seasonYear, 'noaa')
  } catch {
    // Every error above is a failure to load the ZIP list (offline) or to reach or read NOAA
    // (including a timeout).
    if (cached && cached.zip === zip) return success(cached, seasonYear, 'cacheAfterError')
    return failure('network')
  }
}
