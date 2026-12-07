import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CACHE_FALLBACK_NOTICE,
  FROST_LOOKUP_ERRORS,
  isFrostCacheStale,
  lookupFrostDates,
  REQUEST_TIMEOUT_MS,
  sanitizeFrostCache,
  type FetchLike,
  type FrostLookupCache,
  type FrostLookupOptions,
} from './frostLookup'
import {
  DENVER_NORMALS_RESPONSE,
  DENVER_SEARCH_RESPONSE,
  KEY_WEST_NORMALS_RESPONSE,
} from './noaa.fixtures'
import { parseZipCentroids } from './zip'

const CENTROIDS = parseZipCentroids(
  ['80202,39.752,-104.998', '33040,24.585,-81.75', '99999,10,10'].join('\n'),
)

const EMPTY_SEARCH = { count: 0, totalCount: 15616, results: [] }

const KEY_WEST_SEARCH = {
  results: [
    {
      location: { coordinates: [-81.7514, 24.5571], type: 'point' },
      stations: [{ id: 'USW00012836', name: 'KEY WEST INTL AP, FL US' }],
    },
  ],
}

/** A JSON body to reply with, or 'fail' (the request rejects) or 'http500'. */
type Reply = unknown

/**
 * A fake fetch. `searches` are the replies to each station search in order (one per box
 * size tried); `normals` is the reply to the data request. Every URL requested is recorded.
 */
function fakeFetch(searches: Reply[], normals: Reply = DENVER_NORMALS_RESPONSE) {
  const urls: string[] = []
  let searchCount = 0
  const fetch: FetchLike = (url) => {
    urls.push(url)
    const reply = url.includes('/search/') ? searches[searchCount++] : normals
    if (reply === 'fail') return Promise.reject(new TypeError('Failed to fetch'))
    return Promise.resolve({
      ok: reply !== 'http500',
      json: () => Promise.resolve(reply),
    })
  }
  return { fetch, urls }
}

function bboxOf(url: string): string | null {
  return new URL(url).searchParams.get('bbox')
}

const DENVER_CACHE: FrostLookupCache = {
  zip: '80202',
  fetchedOn: '2026-06-01',
  station: {
    id: 'USC00052223',
    name: 'DENVER WATER DEPT, CO US',
    distanceMiles: 2,
    lastFrost: '05/04',
    firstFrost: '10/06',
  },
}

function options(overrides: Partial<FrostLookupOptions>): FrostLookupOptions {
  return {
    zip: '80202',
    seasonYear: '2027',
    today: '2026-12-07',
    fetch: fakeFetch([DENVER_SEARCH_RESPONSE]).fetch,
    loadCentroids: () => Promise.resolve(CENTROIDS),
    ...overrides,
  }
}

describe('lookupFrostDates', () => {
  it('gives the nearest station’s frost dates in the season year', async () => {
    const result = await lookupFrostDates(options({}))
    expect(result).toEqual({
      ok: true,
      lastFrost: '2027-05-04',
      firstFrost: '2027-10-06',
      station: {
        id: 'USC00052223',
        name: 'DENVER WATER DEPT, CO US',
        distanceMiles: 2,
        lastFrost: '05/04',
        firstFrost: '10/06',
      },
      source: 'noaa',
      cache: {
        zip: '80202',
        fetchedOn: '2026-12-07',
        station: {
          id: 'USC00052223',
          name: 'DENVER WATER DEPT, CO US',
          distanceMiles: 2,
          lastFrost: '05/04',
          firstFrost: '10/06',
        },
      },
    })
  })

  it('places the dates in whichever season year it is given', async () => {
    const result = await lookupFrostDates(options({ seasonYear: '2026' }))
    expect(result.ok && [result.lastFrost, result.firstFrost]).toEqual(['2026-05-04', '2026-10-06'])
  })

  it('sends only a bounding box and station ids to NOAA, never the ZIP code', async () => {
    const { fetch, urls } = fakeFetch([DENVER_SEARCH_RESPONSE])
    await lookupFrostDates(options({ fetch }))
    expect(urls).toHaveLength(2)
    for (const url of urls) expect(url).not.toContain('80202')
    expect(bboxOf(urls[0])).toBe('40.002,-105.248,39.502,-104.748')
  })

  it('accepts a ZIP code with spaces around it', async () => {
    const result = await lookupFrostDates(options({ zip: ' 80202 ' }))
    expect(result.ok && result.cache.zip).toBe('80202')
  })

  it('widens the search box until it finds stations', async () => {
    const { fetch, urls } = fakeFetch([EMPTY_SEARCH, EMPTY_SEARCH, DENVER_SEARCH_RESPONSE])
    const result = await lookupFrostDates(options({ fetch }))
    expect(result.ok && result.station.id).toBe('USC00052223')
    expect(urls.filter((u) => u.includes('/search/')).map(bboxOf)).toEqual([
      '40.002,-105.248,39.502,-104.748',
      '40.252,-105.498,39.252,-104.498',
      '40.752,-105.998,38.752,-103.998',
    ])
  })

  it('gives a first frost only when the station has one', async () => {
    const normals = [{ STATION: 'USC00052223', 'ANN-TMIN-PRBLST-T32FP30': '   05/04', 'ANN-TMIN-PRBFST-T32FP30': '-9999' }]
    const result = await lookupFrostDates(options({ fetch: fakeFetch([DENVER_SEARCH_RESPONSE], normals).fetch }))
    expect(result.ok).toBe(true)
    expect(result).not.toHaveProperty('firstFrost')
    expect(result.ok && result.station).not.toHaveProperty('firstFrost')
  })

  describe('errors', () => {
    it.each(['', '8020', 'abcde', '80202-1234'])('rejects the invalid ZIP %j without any request', async (zip) => {
      const { fetch, urls } = fakeFetch([DENVER_SEARCH_RESPONSE])
      const result = await lookupFrostDates(options({ zip, fetch }))
      expect(result).toEqual({ ok: false, reason: 'invalidZip', message: FROST_LOOKUP_ERRORS.invalidZip })
      expect(urls).toEqual([])
    })

    it('says when a ZIP code is not in the list, without any request', async () => {
      const { fetch, urls } = fakeFetch([DENVER_SEARCH_RESPONSE])
      const result = await lookupFrostDates(options({ zip: '00000', fetch }))
      expect(result).toEqual({ ok: false, reason: 'zipNotFound', message: FROST_LOOKUP_ERRORS.zipNotFound })
      expect(urls).toEqual([])
    })

    it('explains that a real ZIP code may be missing from the Census list', () => {
      expect(FROST_LOOKUP_ERRORS.zipNotFound).toContain('PO Box')
      expect(FROST_LOOKUP_ERRORS.zipNotFound).toContain('nearby ZIP code')
    })

    it.each<[string, Partial<FrostLookupOptions>]>([
      ['an invalid today', { today: '2026-02-30' }],
      ['a today in another format', { today: '12/07/2026' }],
      ['a 2-digit season year', { seasonYear: '27' }],
      ['a season year with spaces', { seasonYear: ' 2027' }],
    ])('gives an invalidRequest error, not a throw, for %s', async (_label, overrides) => {
      const { fetch, urls } = fakeFetch([DENVER_SEARCH_RESPONSE])
      const result = await lookupFrostDates(options({ ...overrides, fetch, cached: DENVER_CACHE }))
      expect(result).toEqual({
        ok: false,
        reason: 'invalidRequest',
        message: FROST_LOOKUP_ERRORS.invalidRequest,
      })
      expect(urls).toEqual([])
    })

    it('says when no station is found even in the widest box', async () => {
      const { fetch, urls } = fakeFetch([EMPTY_SEARCH, EMPTY_SEARCH, EMPTY_SEARCH, EMPTY_SEARCH])
      const result = await lookupFrostDates(options({ zip: '99999', fetch }))
      expect(result).toEqual({ ok: false, reason: 'noStation', message: FROST_LOOKUP_ERRORS.noStation })
      expect(urls.map(bboxOf)).toEqual([
        '10.25,9.75,9.75,10.25',
        '10.5,9.5,9.5,10.5',
        '11,9,9,11',
        '12,8,8,12',
      ])
    })

    it('says when nearby stations have no spring frost date, without widening further', async () => {
      const { fetch, urls } = fakeFetch([KEY_WEST_SEARCH], KEY_WEST_NORMALS_RESPONSE)
      const result = await lookupFrostDates(options({ zip: '33040', fetch }))
      expect(result).toEqual({ ok: false, reason: 'noFrostData', message: FROST_LOOKUP_ERRORS.noFrostData })
      expect(urls).toHaveLength(2)
    })

    it.each<[string, Reply[], Reply]>([
      ['the search request fails', ['fail'], DENVER_NORMALS_RESPONSE],
      ['the search returns an HTTP error', ['http500'], DENVER_NORMALS_RESPONSE],
      ['the search response is not a search response', [{ error: 'x' }], DENVER_NORMALS_RESPONSE],
      ['the data request fails', [DENVER_SEARCH_RESPONSE], 'fail'],
      ['the data returns an HTTP error', [DENVER_SEARCH_RESPONSE], 'http500'],
      ['the data response is not a list', [DENVER_SEARCH_RESPONSE], { errorMessage: 'x' }],
      ['a later, wider search fails', [EMPTY_SEARCH, 'fail'], DENVER_NORMALS_RESPONSE],
    ])('gives a network error when %s', async (_label, searches, normals) => {
      const result = await lookupFrostDates(options({ fetch: fakeFetch(searches, normals).fetch }))
      expect(result).toEqual({ ok: false, reason: 'network', message: FROST_LOOKUP_ERRORS.network })
    })

    it('gives a network error when the ZIP list cannot be loaded', async () => {
      const result = await lookupFrostDates(
        options({ loadCentroids: () => Promise.reject(new Error('chunk failed')) }),
      )
      expect(result).toEqual({ ok: false, reason: 'network', message: FROST_LOOKUP_ERRORS.network })
    })
  })

  describe('saved lookups', () => {
    it('uses a fresh saved lookup for the same ZIP without asking NOAA', async () => {
      const { fetch, urls } = fakeFetch([DENVER_SEARCH_RESPONSE])
      const result = await lookupFrostDates(options({ fetch, cached: DENVER_CACHE }))
      expect(urls).toEqual([])
      expect(result).toEqual({
        ok: true,
        lastFrost: '2027-05-04',
        firstFrost: '2027-10-06',
        station: DENVER_CACHE.station,
        source: 'cache',
        cache: DENVER_CACHE,
      })
    })

    it('asks NOAA again when the saved lookup is for another ZIP or stale', async () => {
      const other = { ...DENVER_CACHE, zip: '33040' }
      const old = { ...DENVER_CACHE, fetchedOn: '2025-12-01' }
      for (const cached of [other, old]) {
        const result = await lookupFrostDates(options({ cached }))
        expect(result.ok && result.source).toBe('noaa')
        expect(result.ok && result.cache.fetchedOn).toBe('2026-12-07')
      }
    })

    it('falls back to a saved lookup for the same ZIP, even a stale one, when NOAA fails', async () => {
      const old = { ...DENVER_CACHE, fetchedOn: '2024-04-01' }
      const result = await lookupFrostDates(options({ fetch: fakeFetch(['fail']).fetch, cached: old }))
      expect(result).toEqual({
        ok: true,
        lastFrost: '2027-05-04',
        firstFrost: '2027-10-06',
        station: DENVER_CACHE.station,
        source: 'cacheAfterError',
        notice: CACHE_FALLBACK_NOTICE,
        cache: old,
      })
    })

    it('falls back to a saved lookup when the ZIP list cannot be loaded', async () => {
      const old = { ...DENVER_CACHE, fetchedOn: '2024-04-01' }
      const result = await lookupFrostDates(
        options({ cached: old, loadCentroids: () => Promise.reject(new Error('offline')) }),
      )
      expect(result.ok && result.source).toBe('cacheAfterError')
    })

    it('does not fall back to a saved lookup for another ZIP', async () => {
      const other = { ...DENVER_CACHE, zip: '33040' }
      const result = await lookupFrostDates(options({ fetch: fakeFetch(['fail']).fetch, cached: other }))
      expect(result.ok).toBe(false)
      expect(!result.ok && result.reason).toBe('network')
    })

    it('does not fall back for errors that are not network failures', async () => {
      const { fetch } = fakeFetch([KEY_WEST_SEARCH], KEY_WEST_NORMALS_RESPONSE)
      const cached = { ...DENVER_CACHE, zip: '33040', fetchedOn: '2020-01-01' }
      const result = await lookupFrostDates(options({ zip: '33040', fetch, cached }))
      expect(!result.ok && result.reason).toBe('noFrostData')
    })
  })
})

describe('lookupFrostDates timeouts', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  /** A fetch that never answers, recording the abort signal of each request. */
  function hangingFetch() {
    const signals: (AbortSignal | undefined)[] = []
    const fetch: FetchLike = (_url, init) => {
      signals.push(init?.signal)
      return new Promise(() => {})
    }
    return { fetch, signals }
  }

  it('waits up to 15 seconds per request', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(15_000)
  })

  it('aborts a hung request after the timeout and gives a network error', async () => {
    vi.useFakeTimers()
    const { fetch, signals } = hangingFetch()
    const pending = lookupFrostDates(options({ fetch }))
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1)
    expect(signals).toHaveLength(1)
    expect(signals[0]?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await pending).toEqual({ ok: false, reason: 'network', message: FROST_LOOKUP_ERRORS.network })
    expect(signals[0]?.aborted).toBe(true)
  })

  it('falls back to a saved lookup for the same ZIP when a request times out', async () => {
    vi.useFakeTimers()
    const old = { ...DENVER_CACHE, fetchedOn: '2024-04-01' }
    const pending = lookupFrostDates(options({ fetch: hangingFetch().fetch, cached: old }))
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS)
    const result = await pending
    expect(result.ok && result.source).toBe('cacheAfterError')
  })

  it('times out a response whose body never arrives', async () => {
    vi.useFakeTimers()
    const fetch: FetchLike = () =>
      Promise.resolve({ ok: true, json: () => new Promise<unknown>(() => {}) })
    const pending = lookupFrostDates(options({ fetch, timeoutMs: 50 }))
    await vi.advanceTimersByTimeAsync(50)
    expect((await pending).ok).toBe(false)
  })

  it('times each request separately, so a slow but finished lookup succeeds', async () => {
    vi.useFakeTimers()
    const replies = [DENVER_SEARCH_RESPONSE, DENVER_NORMALS_RESPONSE]
    const fetch: FetchLike = () => {
      const body = replies.shift()
      return new Promise((resolve) => {
        setTimeout(() => resolve({ ok: true, json: () => Promise.resolve(body) }), 100)
      })
    }
    const pending = lookupFrostDates(options({ fetch, timeoutMs: 150 }))
    await vi.advanceTimersByTimeAsync(200)
    expect((await pending).ok).toBe(true)
  })
})

describe('isFrostCacheStale', () => {
  const cache = { ...DENVER_CACHE, fetchedOn: '2026-03-15' }

  it('is fresh for the same ZIP within a year', () => {
    expect(isFrostCacheStale(cache, '80202', '2026-03-15')).toBe(false)
    expect(isFrostCacheStale(cache, '80202', '2026-12-31')).toBe(false)
    expect(isFrostCacheStale(cache, '80202', '2027-03-15')).toBe(false)
  })

  it('is stale more than 365 days later, across a year boundary', () => {
    expect(isFrostCacheStale(cache, '80202', '2027-03-16')).toBe(true)
    expect(isFrostCacheStale(cache, '80202', '2030-01-01')).toBe(true)
  })

  it('counts 365 days across a leap day', () => {
    const leap = { ...DENVER_CACHE, fetchedOn: '2028-02-29' }
    expect(isFrostCacheStale(leap, '80202', '2029-02-28')).toBe(false)
    expect(isFrostCacheStale(leap, '80202', '2029-03-01')).toBe(true)
    const beforeLeap = { ...DENVER_CACHE, fetchedOn: '2027-03-01' }
    expect(isFrostCacheStale(beforeLeap, '80202', '2028-02-29')).toBe(false)
    expect(isFrostCacheStale(beforeLeap, '80202', '2028-03-01')).toBe(true)
  })

  it('is stale for a different ZIP', () => {
    expect(isFrostCacheStale(cache, '80203', '2026-03-15')).toBe(true)
  })

  it('is stale when fetched after today (a wrong clock)', () => {
    expect(isFrostCacheStale(cache, '80202', '2026-03-14')).toBe(true)
  })
})

describe('sanitizeFrostCache', () => {
  it('keeps a valid saved lookup', () => {
    expect(sanitizeFrostCache(DENVER_CACHE)).toEqual(DENVER_CACHE)
  })

  it('keeps a lookup without a first frost, and drops an invalid first frost', () => {
    const { firstFrost: _, ...noFirst } = DENVER_CACHE.station
    expect(sanitizeFrostCache({ ...DENVER_CACHE, station: noFirst })).toEqual({
      ...DENVER_CACHE,
      station: noFirst,
    })
    expect(
      sanitizeFrostCache({ ...DENVER_CACHE, station: { ...DENVER_CACHE.station, firstFrost: '-9999' } }),
    ).toEqual({ ...DENVER_CACHE, station: noFirst })
  })

  it('drops unknown fields and caps the station name', () => {
    const raw = {
      ...DENVER_CACHE,
      extra: 1,
      station: { ...DENVER_CACHE.station, name: 'N'.repeat(300), extra: 2 },
    }
    const clean = sanitizeFrostCache(raw)
    expect(clean).not.toHaveProperty('extra')
    expect(clean?.station).not.toHaveProperty('extra')
    expect(clean?.station.name).toHaveLength(100)
  })

  it.each<[string, unknown]>([
    ['null', null],
    ['an array', []],
    ['a string', 'cache'],
    ['no station', { zip: '80202', fetchedOn: '2026-06-01' }],
    ['a bad ZIP', { ...DENVER_CACHE, zip: '8020' }],
    ['a padded ZIP', { ...DENVER_CACHE, zip: ' 80202' }],
    ['a numeric ZIP', { ...DENVER_CACHE, zip: 80202 }],
    ['a bad fetch date', { ...DENVER_CACHE, fetchedOn: '2026-02-30' }],
    ['a bad station id', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, id: 'x y' } }],
    ['a non-string name', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, name: 5 } }],
    ['no last frost', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, lastFrost: undefined } }],
    ['a bad last frost', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, lastFrost: '02/30' } }],
    ['a fractional distance', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, distanceMiles: 1.5 } }],
    ['a negative distance', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, distanceMiles: -1 } }],
    ['a huge distance', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, distanceMiles: 5000 } }],
    ['a string distance', { ...DENVER_CACHE, station: { ...DENVER_CACHE.station, distanceMiles: '2' } }],
  ])('rejects %s', (_label, raw) => {
    expect(sanitizeFrostCache(raw)).toBeUndefined()
  })
})
