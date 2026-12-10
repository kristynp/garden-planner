import { describe, expect, it } from 'vitest'
import { CACHE_FALLBACK_NOTICE } from './frostLookup'
import { formatMiles, formatStationName, lookupFilledMessage, stationSource } from './frostLookupText'

describe('formatStationName', () => {
  it('title-cases the place, keeps the state code and drops the country', () => {
    expect(formatStationName('DENVER WATER DEPT, CO US')).toBe('Denver Water Dept, CO')
    expect(formatStationName('BOULDER, CO US')).toBe('Boulder, CO')
  })

  it('keeps airport and weather-office abbreviations in capitals', () => {
    expect(formatStationName('DENVER INTL AP, CO US')).toBe('Denver Intl AP, CO')
    expect(formatStationName('CHEYENNE WSFO AP, WY US')).toBe('Cheyenne WSFO AP, WY')
  })

  it('keeps compass points, distances and initials, but not words like NEW', () => {
    expect(formatStationName('FORT COLLINS 2.5 SSW, CO US')).toBe('Fort Collins 2.5 SSW, CO')
    expect(formatStationName('SAN JUAN L M MARIN INTL AP, PR US')).toBe('San Juan L M Marin Intl AP, PR')
    expect(formatStationName('NEW YORK CNTRL PK TWR, NY US')).toBe('New York Cntrl Pk Twr, NY')
  })

  it('capitalizes each part of hyphenated and apostrophe names', () => {
    expect(formatStationName('DENVER-STAPLETON, CO US')).toBe('Denver-Stapleton, CO')
    expect(formatStationName("O'NEILL, NE US")).toBe("O'Neill, NE")
  })

  it('handles names without a comma, extra spaces, or already mixed case', () => {
    expect(formatStationName('MOUNT WASHINGTON')).toBe('Mount Washington')
    expect(formatStationName('  KEY  WEST INTL AP ,  FL US ')).toBe('Key West Intl AP, FL')
    expect(formatStationName('Denver Water Dept, CO US')).toBe('Denver Water Dept, CO')
  })
})

describe('formatMiles', () => {
  it('uses the right word for 0, 1 and more', () => {
    expect(formatMiles(0)).toBe('less than 1 mile')
    expect(formatMiles(1)).toBe('1 mile')
    expect(formatMiles(2)).toBe('2 miles')
  })
})

const DENVER = { name: 'DENVER WATER DEPT, CO US', distanceMiles: 2 }

describe('stationSource', () => {
  it('names the station and its distance', () => {
    expect(stationSource(DENVER)).toBe('NOAA station Denver Water Dept, CO, 2 miles from your ZIP code')
  })
})

describe('lookupFilledMessage', () => {
  it('names both dates and the station', () => {
    expect(lookupFilledMessage({ lastFrost: '2027-05-04', firstFrost: '2027-10-06' }, DENVER)).toBe(
      'Filled in last frost May 4, 2027 and first frost October 6, 2027 from NOAA station Denver Water Dept, CO, 2 miles from your ZIP code.',
    )
  })

  it('says the first frost field was left when there was no first frost', () => {
    expect(lookupFilledMessage({ lastFrost: '2027-02-10' }, DENVER)).toBe(
      'Filled in last frost February 10, 2027 from NOAA station Denver Water Dept, CO, 2 miles from your ZIP code. That station has no typical first fall frost date, so the first frost field was not changed.',
    )
  })

  it('puts a fallback notice first', () => {
    expect(lookupFilledMessage({ lastFrost: '2027-05-04' }, DENVER, CACHE_FALLBACK_NOTICE)).toMatch(
      new RegExp(`^${CACHE_FALLBACK_NOTICE} Filled in last frost May 4, 2027`),
    )
  })
})
