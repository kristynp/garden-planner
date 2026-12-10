import { describe, expect, it } from 'vitest'
import { frostSeasonYear, seasonFrostDates } from './frostSeason'

describe('frostSeasonYear', () => {
  it('keeps the year of a last frost date already entered', () => {
    expect(frostSeasonYear('2025-05-10', '05/04', '2026-12-07')).toBe('2025')
    expect(frostSeasonYear('2028-04-20', '05/04', '2026-01-01')).toBe('2028')
  })

  it('ignores an entered date that is not a real date', () => {
    expect(frostSeasonYear('2027-02-30', '05/04', '2026-03-01')).toBe('2026')
    expect(frostSeasonYear('', '05/04', '2026-03-01')).toBe('2026')
  })

  it('uses this year when today is before the frost month/day', () => {
    expect(frostSeasonYear(undefined, '05/04', '2026-05-03')).toBe('2026')
    expect(frostSeasonYear(undefined, '05/04', '2026-01-01')).toBe('2026')
  })

  it('uses this year when today is on the frost month/day', () => {
    expect(frostSeasonYear(undefined, '05/04', '2026-05-04')).toBe('2026')
  })

  it('uses next year when today is after the frost month/day', () => {
    expect(frostSeasonYear(undefined, '05/04', '2026-05-05')).toBe('2027')
    expect(frostSeasonYear(undefined, '05/04', '2026-12-31')).toBe('2027')
  })

  it('treats February 29 as February 28 in a year that is not a leap year', () => {
    // 2027 has no Feb 29, so the frost falls on Feb 28: today is on it.
    expect(frostSeasonYear(undefined, '02/29', '2027-02-28')).toBe('2027')
    expect(frostSeasonYear(undefined, '02/29', '2027-03-01')).toBe('2028')
    // In a leap year, Feb 29 itself is still upcoming on Feb 29.
    expect(frostSeasonYear(undefined, '02/29', '2028-02-29')).toBe('2028')
    expect(frostSeasonYear(undefined, '02/29', '2028-03-01')).toBe('2029')
  })
})

describe('seasonFrostDates', () => {
  it('puts both normals in the next upcoming season', () => {
    expect(seasonFrostDates({ lastFrost: '05/04', firstFrost: '10/06' }, undefined, '2026-12-07')).toEqual({
      lastFrost: '2027-05-04',
      firstFrost: '2027-10-06',
    })
  })

  it('puts the first frost in the same year as the last frost, even after it has passed', () => {
    // Today is past the first frost but not the last, so both stay in 2026.
    expect(seasonFrostDates({ lastFrost: '05/04', firstFrost: '10/06' }, undefined, '2026-04-01')).toEqual({
      lastFrost: '2026-05-04',
      firstFrost: '2026-10-06',
    })
  })

  it('uses the entered year', () => {
    expect(seasonFrostDates({ lastFrost: '05/04', firstFrost: '10/06' }, '2025-04-30', '2026-12-07')).toEqual({
      lastFrost: '2025-05-04',
      firstFrost: '2025-10-06',
    })
  })

  it('leaves out the first frost when there is none', () => {
    expect(seasonFrostDates({ lastFrost: '05/04' }, undefined, '2026-12-07')).toEqual({
      lastFrost: '2027-05-04',
    })
  })

  it('places a February 29 normal in a leap year as the 29th', () => {
    expect(seasonFrostDates({ lastFrost: '02/29' }, undefined, '2027-03-01')).toEqual({
      lastFrost: '2028-02-29',
    })
  })
})
