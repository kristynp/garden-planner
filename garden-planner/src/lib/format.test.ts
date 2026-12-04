import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  describeBufferedFirstFrost,
  describeBufferedLastFrost,
  EVENT_LABELS,
  formatDateRange,
  formatMonthDay,
  formatMonthDayYear,
  formatMonthYear,
  SHORT_EVENT_LABELS,
} from './format'
import { effectiveFirstFrost, effectiveLastFrost } from './schedule'

describe('formatMonthDay', () => {
  it('uses a short month name and an unpadded day', () => {
    expect(formatMonthDay('2027-03-24')).toBe('Mar 24')
    expect(formatMonthDay('2027-04-07')).toBe('Apr 7')
  })

  it('formats the first and last days of the year', () => {
    expect(formatMonthDay('2027-01-01')).toBe('Jan 1')
    expect(formatMonthDay('2027-12-31')).toBe('Dec 31')
  })

  it('formats a leap day', () => {
    expect(formatMonthDay('2028-02-29')).toBe('Feb 29')
  })

  it('formats every month', () => {
    const months = Array.from({ length: 12 }, (_, i) =>
      formatMonthDay(`2027-${String(i + 1).padStart(2, '0')}-15`),
    )
    expect(months).toEqual([
      'Jan 15', 'Feb 15', 'Mar 15', 'Apr 15', 'May 15', 'Jun 15',
      'Jul 15', 'Aug 15', 'Sep 15', 'Oct 15', 'Nov 15', 'Dec 15',
    ])
  })

  it('throws on an invalid date', () => {
    expect(() => formatMonthDay('2027-02-30')).toThrow()
  })
})

describe('formatMonthDayYear', () => {
  it('appends the year', () => {
    expect(formatMonthDayYear('2027-03-24')).toBe('Mar 24, 2027')
  })
})

describe('formatMonthYear', () => {
  it('uses the full month name', () => {
    expect(formatMonthYear('2027-03-01')).toBe('March 2027')
    expect(formatMonthYear('2026-12-31')).toBe('December 2026')
    expect(formatMonthYear('2028-02-29')).toBe('February 2028')
  })
})

describe('formatDateRange', () => {
  it('joins start and end with an en dash', () => {
    expect(formatDateRange('2027-03-24', '2027-04-07')).toBe('Mar 24 – Apr 7')
  })

  it('shows a single date when start equals end', () => {
    expect(formatDateRange('2027-05-19', '2027-05-19')).toBe('May 19')
  })

  it('handles a range within one month', () => {
    expect(formatDateRange('2027-05-09', '2027-05-18')).toBe('May 9 – May 18')
  })

  it('crosses a leap day', () => {
    expect(formatDateRange('2028-02-28', '2028-03-01')).toBe('Feb 28 – Mar 1')
  })

  it('adds years when the range crosses a year end', () => {
    expect(formatDateRange('2026-12-28', '2027-01-04')).toBe('Dec 28, 2026 – Jan 4, 2027')
  })
})

describe('EVENT_LABELS', () => {
  it('has plain-language steps', () => {
    expect(EVENT_LABELS).toEqual({
      startIndoors: 'Start seeds indoors',
      hardenOff: 'Begin hardening off',
      transplant: 'Transplant outdoors',
      directSow: 'Direct sow outdoors',
      fallPlant: 'Plant in fall',
    })
  })
})

describe('SHORT_EVENT_LABELS', () => {
  it('has a distinct short label for every step', () => {
    expect(Object.keys(SHORT_EVENT_LABELS).sort()).toEqual(Object.keys(EVENT_LABELS).sort())
    const labels = Object.values(SHORT_EVENT_LABELS)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.every((l) => l.length <= 10)).toBe(true)
  })
})

describe('describeBufferedLastFrost', () => {
  it('shows the buffered date and the buffer', () => {
    expect(describeBufferedLastFrost('2027-05-05', 14)).toBe(
      'Planning as if last frost is May 19 (May 5 + 14-day safety buffer)',
    )
  })

  it('crosses a month end', () => {
    expect(describeBufferedLastFrost('2027-04-25', 14)).toBe(
      'Planning as if last frost is May 9 (Apr 25 + 14-day safety buffer)',
    )
  })

  it('crosses a leap day', () => {
    expect(describeBufferedLastFrost('2028-02-20', 14)).toBe(
      'Planning as if last frost is Mar 5 (Feb 20 + 14-day safety buffer)',
    )
  })

  it('says so when there is no buffer', () => {
    expect(describeBufferedLastFrost('2027-05-05', 0)).toBe(
      'Planning as if last frost is May 5 (May 5, no safety buffer)',
    )
  })

  it('adds years when the buffer crosses a year end', () => {
    expect(describeBufferedLastFrost('2026-12-25', 14)).toBe(
      'Planning as if last frost is Jan 8, 2027 (Dec 25, 2026 + 14-day safety buffer)',
    )
  })

  it('agrees with effectiveLastFrost', () => {
    const settings = { lastFrost: '2027-05-05', safetyBufferDays: 9 }
    expect(effectiveLastFrost(settings)).toBe('2027-05-14')
    expect(describeBufferedLastFrost('2027-05-05', 9)).toContain('is May 14 ')
  })
})

describe('describeBufferedFirstFrost', () => {
  it('moves the fall frost earlier and shows the buffer', () => {
    expect(describeBufferedFirstFrost('2027-10-07', 14)).toBe(
      'Planning as if first fall frost is Sep 23 (Oct 7 − 14-day safety buffer)',
    )
  })

  it('says so when there is no buffer', () => {
    expect(describeBufferedFirstFrost('2027-10-07', 0)).toBe(
      'Planning as if first fall frost is Oct 7 (Oct 7, no safety buffer)',
    )
  })

  it('adds years when the buffer crosses a year start', () => {
    expect(describeBufferedFirstFrost('2027-01-05', 14)).toBe(
      'Planning as if first fall frost is Dec 22, 2026 (Jan 5, 2027 − 14-day safety buffer)',
    )
  })

  it('agrees with effectiveFirstFrost', () => {
    const settings = { lastFrost: '2027-05-05', firstFrost: '2027-10-07', safetyBufferDays: 14 }
    expect(effectiveFirstFrost(settings)).toBe('2027-09-23')
    expect(describeBufferedFirstFrost('2027-10-07', 14)).toContain('is Sep 23 ')
  })
})

// Formatting must never go through local-time Date parsing; check extreme offsets.
// getTimezoneOffset() on 2026-01-01 (minutes, positive = behind UTC) per zone.
const ZONES = [
  { tz: 'Pacific/Kiritimati', januaryOffset: -840 },
  { tz: 'Pacific/Pago_Pago', januaryOffset: 660 },
  { tz: 'America/Los_Angeles', januaryOffset: 480 },
]

describe.each(ZONES)(
  'time zone independence (TZ=$tz)',
  ({ tz, januaryOffset }) => {
    beforeEach(() => {
      vi.stubEnv('TZ', tz)
      // Guard: fail loudly if the runtime ignores the TZ change.
      expect(new Date(Date.UTC(2026, 0, 1)).getTimezoneOffset()).toBe(januaryOffset)
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it('formats month and year boundaries without shifting', () => {
      expect(formatMonthDay('2027-01-01')).toBe('Jan 1')
      expect(formatMonthDay('2026-12-31')).toBe('Dec 31')
      expect(formatMonthYear('2027-03-01')).toBe('March 2027')
      expect(formatDateRange('2027-03-31', '2027-04-01')).toBe('Mar 31 – Apr 1')
    })
  },
)
