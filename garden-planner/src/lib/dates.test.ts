import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  addWeeks,
  assertIsoDate,
  compareDates,
  isValidIsoDate,
  parseIsoDate,
} from './dates'

describe('addDays', () => {
  it('adds within a month', () => {
    expect(addDays('2026-05-05', 14)).toBe('2026-05-19')
  })

  it('crosses a month end', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-04-30', 1)).toBe('2026-05-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('crosses a year end in both directions', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('handles leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2000-02-28', 1)).toBe('2000-02-29')
    expect(addDays('2100-02-28', 1)).toBe('2100-03-01')
  })

  it('returns the same date for 0', () => {
    expect(addDays('2026-07-04', 0)).toBe('2026-07-04')
  })

  it('rejects non-integer day counts', () => {
    expect(() => addDays('2026-07-04', 1.5)).toThrow(/integer/)
    expect(() => addDays('2026-07-04', Number.NaN)).toThrow(/integer/)
  })
})

describe('addWeeks', () => {
  it('adds positive, negative and zero weeks', () => {
    expect(addWeeks('2026-05-19', 2)).toBe('2026-06-02')
    expect(addWeeks('2026-05-19', -8)).toBe('2026-03-24')
    expect(addWeeks('2026-05-19', 0)).toBe('2026-05-19')
  })

  it('rejects non-integer week counts', () => {
    expect(() => addWeeks('2026-05-19', 0.5)).toThrow(/integer/)
  })
})

describe('validation', () => {
  const invalid = [
    '2026-02-30',
    '2026-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '2026-01-00',
    '2026-1-05',
    '26-01-05',
    '2026/01/05',
    '2026-01-05T00:00:00Z',
    ' 2026-01-05',
    '',
  ]

  it.each(invalid)('throws a clear error for %j', (value) => {
    expect(() => addDays(value, 1)).toThrow(/Invalid date/)
    expect(() => assertIsoDate(value)).toThrow(/Invalid date/)
    expect(isValidIsoDate(value)).toBe(false)
  })

  it('rejects non-strings', () => {
    expect(isValidIsoDate(20260105)).toBe(false)
    expect(isValidIsoDate(undefined)).toBe(false)
    expect(() => assertIsoDate(null)).toThrow(/Invalid date/)
  })

  it('accepts real dates including leap days', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true)
    expect(isValidIsoDate('2000-02-29')).toBe(true)
    expect(isValidIsoDate('2100-02-29')).toBe(false)
    expect(() => assertIsoDate('2026-12-31')).not.toThrow()
  })

  it('handles years below 100 without the 1900 offset', () => {
    expect(addDays('0099-12-31', 1)).toBe('0100-01-01')
  })

  it('parses into numeric parts', () => {
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 })
    expect(() => parseIsoDate('2026-02-30')).toThrow(/Invalid date/)
  })
})

describe('compareDates', () => {
  it('orders dates', () => {
    expect(compareDates('2026-01-01', '2026-01-02')).toBeLessThan(0)
    expect(compareDates('2027-01-01', '2026-12-31')).toBeGreaterThan(0)
    expect(compareDates('2026-05-19', '2026-05-19')).toBe(0)
  })

  it('throws on invalid input', () => {
    expect(() => compareDates('2026-02-30', '2026-01-01')).toThrow(/Invalid date/)
  })
})

// A local-time implementation (e.g. new Date('YYYY-MM-DD') + local getters, or adding
// 24h of milliseconds to local midnight) breaks in these zones around DST changes or
// at extreme UTC offsets. Node honours runtime changes to process.env.TZ, which
// vi.stubEnv sets (and vi.unstubAllEnvs restores).
// getTimezoneOffset() on 2026-01-01 (minutes, positive = behind UTC) per zone.
const ZONES = [
  { tz: 'America/New_York', januaryOffset: 300 },
  { tz: 'America/Los_Angeles', januaryOffset: 480 },
  { tz: 'Pacific/Kiritimati', januaryOffset: -840 },
  { tz: 'Pacific/Pago_Pago', januaryOffset: 660 },
]

describe.each(ZONES)(
  'time zone independence (TZ=$tz)',
  ({ tz, januaryOffset }) => {
    beforeEach(() => {
      vi.stubEnv('TZ', tz)
      // Guard: if the runtime ignores TZ changes (e.g. some worker pools), fail loudly
      // instead of silently testing in the host zone.
      expect(new Date(Date.UTC(2026, 0, 1)).getTimezoneOffset()).toBe(januaryOffset)
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it('crosses the US spring-forward change (2026-03-08)', () => {
      expect(addDays('2026-03-07', 1)).toBe('2026-03-08')
      expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
      expect(addDays('2026-03-09', -1)).toBe('2026-03-08')
      expect(addWeeks('2026-03-01', 2)).toBe('2026-03-15')
    })

    it('crosses the US fall-back change (2026-11-01)', () => {
      expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
      expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
      expect(addDays('2026-11-02', -1)).toBe('2026-11-01')
      expect(addWeeks('2026-10-25', 2)).toBe('2026-11-08')
    })

    it('round-trips a date unchanged', () => {
      expect(addDays('2026-05-05', 0)).toBe('2026-05-05')
      expect(parseIsoDate('2026-01-01')).toEqual({ year: 2026, month: 1, day: 1 })
    })
  },
)
