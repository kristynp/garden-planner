import { describe, expect, it } from 'vitest'
import {
  boxAround,
  distanceMiles,
  monthDayToIsoDate,
  normalsUrl,
  parseMonthDay,
  parseNormals,
  parseStationSearch,
  pickNearestStation,
  stationSearchUrl,
  type Station,
  type StationNormals,
} from './noaa'
import {
  DENVER_80202,
  DENVER_NORMALS_RESPONSE,
  DENVER_SEARCH_RESPONSE,
  KEY_WEST_NORMALS_RESPONSE,
} from './noaa.fixtures'

describe('boxAround', () => {
  it('reaches the half width in each direction, rounded to 3 decimals', () => {
    expect(boxAround(DENVER_80202, 0.5)).toEqual({
      north: 40.252,
      west: -105.498,
      south: 39.252,
      east: -104.498,
    })
  })

  it('stays within valid latitudes and longitudes', () => {
    expect(boxAround({ lat: 89.5, lon: 179.5 }, 2)).toEqual({
      north: 90,
      west: 177.5,
      south: 87.5,
      east: 180,
    })
    expect(boxAround({ lat: -89.5, lon: -179.5 }, 2)).toEqual({
      north: -87.5,
      west: -180,
      south: -90,
      east: -177.5,
    })
  })
})

describe('stationSearchUrl', () => {
  it('asks for stations with a last frost normal in the box, as N,W,S,E', () => {
    const url = new URL(stationSearchUrl(boxAround(DENVER_80202, 0.5)))
    expect(url.origin + url.pathname).toBe('https://www.ncei.noaa.gov/access/services/search/v1/data')
    expect(url.searchParams.get('dataset')).toBe('normals-annualseasonal-1991-2020')
    expect(url.searchParams.get('bbox')).toBe('40.252,-105.498,39.252,-104.498')
    expect(url.searchParams.get('dataTypes')).toBe('ANN-TMIN-PRBLST-T32FP30')
    expect(url.searchParams.get('limit')).toBe('50')
  })
})

describe('normalsUrl', () => {
  it('asks for both 30% frost normals of the stations as JSON', () => {
    const url = new URL(normalsUrl(['USC00052223', 'USW00023062']))
    expect(url.origin + url.pathname).toBe('https://www.ncei.noaa.gov/access/services/data/v1')
    expect(url.searchParams.get('dataset')).toBe('normals-annualseasonal-1991-2020')
    expect(url.searchParams.get('stations')).toBe('USC00052223,USW00023062')
    expect(url.searchParams.get('dataTypes')).toBe(
      'ANN-TMIN-PRBLST-T32FP30,ANN-TMIN-PRBFST-T32FP30',
    )
    expect(url.searchParams.get('format')).toBe('json')
  })
})

describe('parseStationSearch', () => {
  it('reads id, name and location from a real (trimmed) response', () => {
    const stations = parseStationSearch(DENVER_SEARCH_RESPONSE)
    expect(stations).toHaveLength(5)
    expect(stations?.[1]).toEqual({
      id: 'USC00052223',
      name: 'DENVER WATER DEPT, CO US',
      lat: 39.7294,
      lon: -105.0083,
    })
  })

  it('returns no stations for an empty search', () => {
    expect(parseStationSearch({ count: 0, results: [] })).toEqual([])
  })

  it('is undefined for something that is not a search response', () => {
    expect(parseStationSearch(null)).toBeUndefined()
    expect(parseStationSearch([])).toBeUndefined()
    expect(parseStationSearch({ error: 'oops' })).toBeUndefined()
    expect(parseStationSearch({ results: 'nope' })).toBeUndefined()
  })

  it('skips results missing an id, a name or a valid location, and duplicates', () => {
    const good = DENVER_SEARCH_RESPONSE.results[1]
    const stations = parseStationSearch({
      results: [
        null,
        { ...good, stations: [] },
        { ...good, stations: [{ id: 'bad id!', name: 'X' }] },
        { ...good, stations: [{ id: 'USC00000001' }] },
        { ...good, location: undefined },
        { ...good, location: { coordinates: ['-105', '39'] } },
        { ...good, location: { coordinates: [-200, 39] } },
        { ...good, location: { coordinates: [-105, 95] } },
        good,
        good,
      ],
    })
    expect(stations?.map((s) => s.id)).toEqual(['USC00052223'])
  })

  it('names a station by its id when its name is blank, and caps long names', () => {
    const good = DENVER_SEARCH_RESPONSE.results[1]
    const blank = parseStationSearch({
      results: [{ ...good, stations: [{ id: 'USC00052223', name: '   ' }] }],
    })
    expect(blank?.[0].name).toBe('USC00052223')
    const long = parseStationSearch({
      results: [{ ...good, stations: [{ id: 'USC00052223', name: 'A'.repeat(500) }] }],
    })
    expect(long?.[0].name).toHaveLength(100)
  })
})

describe('parseMonthDay', () => {
  it('trims the padding NOAA adds', () => {
    expect(parseMonthDay('   05/08')).toBe('05/08')
    expect(parseMonthDay('10/06')).toBe('10/06')
  })

  it('accepts month and year boundaries and February 29', () => {
    expect(parseMonthDay('01/01')).toBe('01/01')
    expect(parseMonthDay('12/31')).toBe('12/31')
    expect(parseMonthDay('02/29')).toBe('02/29')
  })

  it.each([' -9999.0', '-9999', '-6666', '-7777', '', '   ', '5/8', '13/01', '00/10', '04/31', '02/30', '05/00', '05-08', '2027-05-08'])(
    'rejects %j',
    (value) => expect(parseMonthDay(value)).toBeUndefined(),
  )

  it.each([null, undefined, 508, {}])('rejects the non-string %j', (value) => {
    expect(parseMonthDay(value)).toBeUndefined()
  })
})

describe('parseNormals', () => {
  it('reads both frost values per station from a real response', () => {
    const normals = parseNormals(DENVER_NORMALS_RESPONSE)
    expect(normals?.size).toBe(5)
    expect(normals?.get('USW00023062')).toEqual({ lastFrost: '05/08', firstFrost: '10/03' })
  })

  it('leaves out sentinel and blank values', () => {
    const normals = parseNormals([
      ...KEY_WEST_NORMALS_RESPONSE,
      { STATION: 'USC00000001', 'ANN-TMIN-PRBLST-T32FP30': '   04/20', 'ANN-TMIN-PRBFST-T32FP30': '   ' },
      { STATION: 'USC00000002', 'ANN-TMIN-PRBLST-T32FP30': '' },
      { STATION: 'USC00000003' },
    ])
    expect(normals?.get('USW00012836')).toEqual({})
    expect(normals?.get('USC00000001')).toEqual({ lastFrost: '04/20' })
    expect(normals?.get('USC00000002')).toEqual({})
    expect(normals?.get('USC00000003')).toEqual({})
  })

  it('skips rows without a valid station id', () => {
    const normals = parseNormals([null, { 'ANN-TMIN-PRBLST-T32FP30': '05/08' }, { STATION: 'a b' }])
    expect(normals?.size).toBe(0)
  })

  it('is undefined for something that is not a list of rows', () => {
    expect(parseNormals({ errorMessage: 'bad' })).toBeUndefined()
    expect(parseNormals(null)).toBeUndefined()
  })
})

describe('monthDayToIsoDate', () => {
  it('places the month and day in the year', () => {
    expect(monthDayToIsoDate('05/08', '2027')).toBe('2027-05-08')
    expect(monthDayToIsoDate('01/01', '2027')).toBe('2027-01-01')
    expect(monthDayToIsoDate('12/31', '2026')).toBe('2026-12-31')
  })

  it('keeps February 29 in a leap year and moves it to February 28 otherwise', () => {
    expect(monthDayToIsoDate('02/29', '2028')).toBe('2028-02-29')
    expect(monthDayToIsoDate('02/29', '2000')).toBe('2000-02-29')
    expect(monthDayToIsoDate('02/29', '2027')).toBe('2027-02-28')
    expect(monthDayToIsoDate('02/29', '2100')).toBe('2100-02-28')
  })
})

describe('distanceMiles', () => {
  it('is zero between a point and itself', () => {
    expect(distanceMiles(DENVER_80202, DENVER_80202)).toBe(0)
  })

  it('matches known great-circle distances', () => {
    // One degree of latitude is about 69.1 miles.
    expect(distanceMiles({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(69.09, 1)
    // Denver to Kansas City is about 558 miles.
    const kansasCity = { lat: 39.0997, lon: -94.5786 }
    expect(distanceMiles(DENVER_80202, kansasCity)).toBeGreaterThan(550)
    expect(distanceMiles(DENVER_80202, kansasCity)).toBeLessThan(565)
  })

  it('is the same in both directions, and shrinks with latitude for a degree of longitude', () => {
    const a = { lat: 39.7, lon: -105 }
    const b = { lat: 39.7, lon: -104 }
    expect(distanceMiles(a, b)).toBeCloseTo(distanceMiles(b, a), 10)
    expect(distanceMiles(a, b)).toBeLessThan(distanceMiles({ lat: 0, lon: -105 }, { lat: 0, lon: -104 }))
  })
})

describe('pickNearestStation', () => {
  const stations = parseStationSearch(DENVER_SEARCH_RESPONSE) ?? []
  const normals = parseNormals(DENVER_NORMALS_RESPONSE) ?? new Map<string, StationNormals>()

  it('picks the nearest station to the ZIP code', () => {
    const nearest = pickNearestStation(DENVER_80202, stations, normals)
    expect(nearest?.station.id).toBe('USC00052223')
    expect(nearest?.lastFrost).toBe('05/04')
    expect(nearest?.firstFrost).toBe('10/06')
    expect(nearest?.distanceMiles).toBeCloseTo(1.66, 1)
  })

  it('skips nearer stations without a last frost value, or left out of the data', () => {
    const withGaps = new Map(normals)
    withGaps.set('USC00052223', { firstFrost: '10/06' })
    withGaps.delete('USC00054762')
    const nearest = pickNearestStation(DENVER_80202, stations, withGaps)
    expect(nearest?.station.id).toBe('USW00023062')
  })

  it('keeps a station whose first frost is missing', () => {
    const noFirst = new Map(normals)
    noFirst.set('USC00052223', { lastFrost: '05/04' })
    const nearest = pickNearestStation(DENVER_80202, stations, noFirst)
    expect(nearest?.station.id).toBe('USC00052223')
    expect(nearest).not.toHaveProperty('firstFrost')
  })

  it('is undefined when no station has a last frost value', () => {
    expect(pickNearestStation(DENVER_80202, stations, new Map())).toBeUndefined()
    expect(pickNearestStation(DENVER_80202, [], normals)).toBeUndefined()
  })

  it('keeps the first of two equally near stations', () => {
    const twin: Station = { ...stations[1], id: 'USC99999999' }
    const both = new Map(normals)
    both.set(twin.id, { lastFrost: '05/01' })
    expect(pickNearestStation(DENVER_80202, [stations[1], twin], both)?.station.id).toBe(
      'USC00052223',
    )
  })
})
