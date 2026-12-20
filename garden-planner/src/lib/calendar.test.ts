import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addMonths,
  arrowTarget,
  buildMonthWeeks,
  compareMonths,
  dayOfWeek,
  daysInMonth,
  defaultActiveDate,
  eventDateRange,
  eventMonthRange,
  eventsOnDate,
  firstOfMonth,
  formatWeekdayDate,
  initialMonth,
  isInMonth,
  isMonthInRange,
  localIsoDate,
  monthKey,
  monthOf,
} from './calendar'
import type { PlantEventKind, ScheduleEvent } from './schedule'

function event(start: string, end: string, kind: PlantEventKind = 'startIndoors'): ScheduleEvent {
  return { plantId: 'tomato', kind, start, end }
}

describe('month helpers', () => {
  it('gets the month of a date and its first day and key', () => {
    expect(monthOf('2027-04-08')).toEqual({ year: 2027, month: 4 })
    expect(firstOfMonth({ year: 2027, month: 4 })).toBe('2027-04-01')
    expect(monthKey({ year: 2027, month: 4 })).toBe('2027-04')
    expect(monthKey({ year: 33, month: 12 })).toBe('0033-12')
  })

  it('counts days per month, including leap years', () => {
    expect(daysInMonth({ year: 2027, month: 1 })).toBe(31)
    expect(daysInMonth({ year: 2027, month: 4 })).toBe(30)
    expect(daysInMonth({ year: 2027, month: 2 })).toBe(28)
    expect(daysInMonth({ year: 2028, month: 2 })).toBe(29)
    expect(daysInMonth({ year: 2000, month: 2 })).toBe(29)
    expect(daysInMonth({ year: 2100, month: 2 })).toBe(28)
  })

  it('checks whether a date is in a month', () => {
    expect(isInMonth('2027-03-31', { year: 2027, month: 3 })).toBe(true)
    expect(isInMonth('2027-04-01', { year: 2027, month: 3 })).toBe(false)
    expect(isInMonth('2026-03-15', { year: 2027, month: 3 })).toBe(false)
  })

  it('compares months', () => {
    expect(compareMonths({ year: 2027, month: 3 }, { year: 2027, month: 4 })).toBe(-1)
    expect(compareMonths({ year: 2027, month: 1 }, { year: 2026, month: 12 })).toBe(1)
    expect(compareMonths({ year: 2027, month: 5 }, { year: 2027, month: 5 })).toBe(0)
  })
})

describe('addMonths', () => {
  it('moves within a year', () => {
    expect(addMonths({ year: 2027, month: 3 }, 1)).toEqual({ year: 2027, month: 4 })
    expect(addMonths({ year: 2027, month: 3 }, -2)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2027, month: 3 }, 0)).toEqual({ year: 2027, month: 3 })
  })

  it('crosses a year end in both directions', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
    expect(addMonths({ year: 2027, month: 1 }, -13)).toEqual({ year: 2025, month: 12 })
    expect(addMonths({ year: 2027, month: 11 }, 14)).toEqual({ year: 2029, month: 1 })
  })

  it('rejects non-integer counts', () => {
    expect(() => addMonths({ year: 2027, month: 1 }, 0.5)).toThrow(/integer/)
  })
})

describe('dayOfWeek and formatWeekdayDate', () => {
  it('returns 0 for Sunday through 6 for Saturday', () => {
    expect(dayOfWeek('2027-03-28')).toBe(0)
    expect(dayOfWeek('2027-04-08')).toBe(4)
    expect(dayOfWeek('2027-05-01')).toBe(6)
    expect(dayOfWeek('2028-02-29')).toBe(2)
  })

  it('does not map years 0-99 to the 1900s', () => {
    // 0033-01-01 was a Saturday (proleptic Gregorian); 1933-01-01 was a Sunday.
    expect(dayOfWeek('0033-01-01')).toBe(6)
  })

  it('formats a day with its weekday', () => {
    expect(formatWeekdayDate('2027-04-08')).toBe('Thu, Apr 8, 2027')
    expect(formatWeekdayDate('2026-12-31')).toBe('Thu, Dec 31, 2026')
  })
})

describe('buildMonthWeeks', () => {
  it('starts weeks on Sunday and pads days outside the month with null', () => {
    // April 2027 starts on a Thursday and ends on a Friday.
    const weeks = buildMonthWeeks({ year: 2027, month: 4 })
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([null, null, null, null, '2027-04-01', '2027-04-02', '2027-04-03'])
    expect(weeks[4]).toEqual(['2027-04-25', '2027-04-26', '2027-04-27', '2027-04-28', '2027-04-29', '2027-04-30', null])
    expect(weeks.every((w) => w.length === 7)).toBe(true)
  })

  it('handles a month starting on Saturday that spans 6 weeks', () => {
    // May 2027 starts on a Saturday and has 31 days.
    const weeks = buildMonthWeeks({ year: 2027, month: 5 })
    expect(weeks).toHaveLength(6)
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2027-05-01'])
    expect(weeks[5]).toEqual(['2027-05-30', '2027-05-31', null, null, null, null, null])
  })

  it('handles a month starting on Sunday with no leading padding', () => {
    // August 2027 starts on a Sunday.
    const weeks = buildMonthWeeks({ year: 2027, month: 8 })
    expect(weeks[0][0]).toBe('2027-08-01')
  })

  it('fits a non-leap February starting on Sunday into exactly 4 weeks', () => {
    // February 2026 starts on a Sunday.
    const weeks = buildMonthWeeks({ year: 2026, month: 2 })
    expect(weeks).toHaveLength(4)
    expect(weeks[0][0]).toBe('2026-02-01')
    expect(weeks[3][6]).toBe('2026-02-28')
  })

  it('includes Feb 29 in a leap year', () => {
    // February 2028 starts on a Tuesday.
    const weeks = buildMonthWeeks({ year: 2028, month: 2 })
    const days = weeks.flat().filter((d) => d !== null)
    expect(days).toHaveLength(29)
    expect(days.at(-1)).toBe('2028-02-29')
    expect(weeks[0].slice(0, 3)).toEqual([null, null, '2028-02-01'])
  })

  it('has 28 days in a non-leap February', () => {
    const days = buildMonthWeeks({ year: 2027, month: 2 }).flat().filter((d) => d !== null)
    expect(days).toHaveLength(28)
    expect(days.at(-1)).toBe('2027-02-28')
  })
})

describe('eventsOnDate', () => {
  const tomatoStart = event('2027-03-24', '2027-04-07')
  const hardenOff = event('2027-05-19', '2027-05-25', 'hardenOff')
  const single = event('2027-04-07', '2027-04-07', 'transplant')
  const events = [tomatoStart, single, hardenOff]

  it('includes both ends of a range', () => {
    expect(eventsOnDate(events, '2027-03-24')).toEqual([tomatoStart])
    expect(eventsOnDate(events, '2027-04-07')).toEqual([tomatoStart, single])
  })

  it('excludes the days just outside a range', () => {
    expect(eventsOnDate(events, '2027-03-23')).toEqual([])
    expect(eventsOnDate(events, '2027-04-08')).toEqual([])
  })

  it('works across a month boundary', () => {
    expect(eventsOnDate(events, '2027-03-31')).toEqual([tomatoStart])
    expect(eventsOnDate(events, '2027-04-01')).toEqual([tomatoStart])
  })

  it('returns nothing for no events', () => {
    expect(eventsOnDate([], '2027-03-24')).toEqual([])
  })

  it('includes perennial care tasks, across a year end', () => {
    const care: ScheduleEvent = {
      kind: 'perennialCare',
      perennialId: 'perennial-iris',
      action: 'cutBack',
      title: 'Cut back (only yellow or brown leaves)',
      start: '2027-12-27',
      end: '2028-01-17',
    }
    expect(eventsOnDate([tomatoStart, care], '2027-12-31')).toEqual([care])
    expect(eventsOnDate([care], '2028-01-01')).toEqual([care])
    expect(eventsOnDate([care], '2028-01-18')).toEqual([])
  })
})

describe('initialMonth', () => {
  const events = [event('2027-03-24', '2027-04-07'), event('2027-05-19', '2027-06-02', 'transplant')]

  it("uses today's month when it is between the first and last event", () => {
    expect(initialMonth(events, '2027-04-20')).toEqual({ year: 2027, month: 4 })
  })

  it('includes the months of the first start and the last end', () => {
    // Same month as the first start, but before it.
    expect(initialMonth(events, '2027-03-01')).toEqual({ year: 2027, month: 3 })
    // Same month as the last end, but after it.
    expect(initialMonth(events, '2027-06-30')).toEqual({ year: 2027, month: 6 })
  })

  it('uses the first event month when today is before or after the range', () => {
    expect(initialMonth(events, '2026-12-04')).toEqual({ year: 2027, month: 3 })
    expect(initialMonth(events, '2027-07-01')).toEqual({ year: 2027, month: 3 })
    expect(initialMonth(events, '2028-04-20')).toEqual({ year: 2027, month: 3 })
  })

  it('does not assume the events are sorted', () => {
    const unsorted = [event('2027-09-23', '2027-10-14', 'fallPlant'), event('2027-03-24', '2027-04-07')]
    expect(initialMonth(unsorted, '2026-12-04')).toEqual({ year: 2027, month: 3 })
    expect(initialMonth(unsorted, '2027-10-01')).toEqual({ year: 2027, month: 10 })
  })

  it('works when the range crosses a year end', () => {
    const winter = [event('2026-11-20', '2027-01-10', 'fallPlant')]
    expect(initialMonth(winter, '2027-01-05')).toEqual({ year: 2027, month: 1 })
    expect(initialMonth(winter, '2026-12-25')).toEqual({ year: 2026, month: 12 })
    expect(initialMonth(winter, '2027-02-01')).toEqual({ year: 2026, month: 11 })
  })

  it("uses today's month when there are no events", () => {
    expect(initialMonth([], '2026-12-04')).toEqual({ year: 2026, month: 12 })
  })
})

describe('eventMonthRange and isMonthInRange', () => {
  const events = [event('2027-05-19', '2027-06-02'), event('2026-11-20', '2027-01-10')]

  it('spans the earliest start month to the latest end month', () => {
    expect(eventMonthRange(events)).toEqual({
      first: { year: 2026, month: 11 },
      last: { year: 2027, month: 6 },
    })
    expect(eventMonthRange([])).toBeUndefined()
  })

  it('checks months against the range inclusively, across a year end', () => {
    expect(isMonthInRange({ year: 2026, month: 10 }, events)).toBe(false)
    expect(isMonthInRange({ year: 2026, month: 11 }, events)).toBe(true)
    expect(isMonthInRange({ year: 2027, month: 2 }, events)).toBe(true)
    expect(isMonthInRange({ year: 2027, month: 6 }, events)).toBe(true)
    expect(isMonthInRange({ year: 2027, month: 7 }, events)).toBe(false)
    expect(isMonthInRange({ year: 2027, month: 3 }, [])).toBe(false)
  })
})

describe('defaultActiveDate', () => {
  const events = [event('2027-03-24', '2027-04-07')]

  it('prefers today when it is in the month', () => {
    expect(defaultActiveDate({ year: 2027, month: 3 }, events, '2027-03-10')).toBe('2027-03-10')
  })

  it('otherwise uses the first day in the month with events', () => {
    expect(defaultActiveDate({ year: 2027, month: 3 }, events, '2026-12-04')).toBe('2027-03-24')
    expect(defaultActiveDate({ year: 2027, month: 4 }, events, '2026-12-04')).toBe('2027-04-01')
  })

  it('falls back to the 1st', () => {
    expect(defaultActiveDate({ year: 2027, month: 5 }, events, '2026-12-04')).toBe('2027-05-01')
  })
})

describe('arrowTarget', () => {
  it('moves by a day left and right and by a week up and down', () => {
    expect(arrowTarget('2027-04-08', 'ArrowLeft')).toBe('2027-04-07')
    expect(arrowTarget('2027-04-08', 'ArrowRight')).toBe('2027-04-09')
    expect(arrowTarget('2027-04-08', 'ArrowUp')).toBe('2027-04-01')
    expect(arrowTarget('2027-04-08', 'ArrowDown')).toBe('2027-04-15')
  })

  it('crosses month and year boundaries', () => {
    expect(arrowTarget('2027-03-31', 'ArrowRight')).toBe('2027-04-01')
    expect(arrowTarget('2027-04-01', 'ArrowLeft')).toBe('2027-03-31')
    expect(arrowTarget('2027-04-03', 'ArrowUp')).toBe('2027-03-27')
    expect(arrowTarget('2026-12-28', 'ArrowDown')).toBe('2027-01-04')
    expect(arrowTarget('2027-01-01', 'ArrowLeft')).toBe('2026-12-31')
  })

  it('handles leap days', () => {
    expect(arrowTarget('2028-02-28', 'ArrowRight')).toBe('2028-02-29')
    expect(arrowTarget('2027-02-28', 'ArrowRight')).toBe('2027-03-01')
    expect(arrowTarget('2028-02-22', 'ArrowDown')).toBe('2028-02-29')
  })

  it('ignores other keys', () => {
    expect(arrowTarget('2027-04-08', 'Enter')).toBeUndefined()
    expect(arrowTarget('2027-04-08', 'Home')).toBeUndefined()
    expect(arrowTarget('2027-04-08', 'toString')).toBeUndefined()
  })
})

describe('localIsoDate', () => {
  it('reads the local calendar date and pads its parts', () => {
    expect(localIsoDate(new Date(2027, 3, 8, 12))).toBe('2027-04-08')
    expect(localIsoDate(new Date(2028, 1, 29, 0, 0))).toBe('2028-02-29')
  })
})

// Grid building must never depend on the host zone; "today" must follow the local calendar.
// getTimezoneOffset() on 2026-01-01 (minutes, positive = behind UTC) per zone.
const ZONES = [
  { tz: 'America/Los_Angeles', januaryOffset: 480, localDate: '2026-12-31' },
  { tz: 'Pacific/Kiritimati', januaryOffset: -840, localDate: '2027-01-01' },
  { tz: 'Pacific/Pago_Pago', januaryOffset: 660, localDate: '2026-12-31' },
]

describe.each(ZONES)(
  'time zone independence (TZ=$tz)',
  ({ tz, januaryOffset, localDate }) => {
    beforeEach(() => {
      vi.stubEnv('TZ', tz)
      // Guard: fail loudly if the runtime ignores the TZ change.
      expect(new Date(Date.UTC(2026, 0, 1)).getTimezoneOffset()).toBe(januaryOffset)
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    it('builds the same grid in every zone', () => {
      const weeks = buildMonthWeeks({ year: 2027, month: 5 })
      expect(weeks[0][6]).toBe('2027-05-01')
      expect(dayOfWeek('2027-01-01')).toBe(5)
      expect(formatWeekdayDate('2027-03-14')).toBe('Sun, Mar 14, 2027')
      expect(arrowTarget('2027-03-13', 'ArrowRight')).toBe('2027-03-14')
    })

    it('takes today from the local calendar, not UTC', () => {
      // 2026-12-31 13:30 UTC is already New Year's Day in Kiritimati (UTC+14).
      expect(localIsoDate(new Date(Date.UTC(2026, 11, 31, 13, 30)))).toBe(localDate)
    })
  },
)

describe('eventDateRange', () => {
  it('is undefined for no events', () => {
    expect(eventDateRange([])).toBeUndefined()
  })

  it('uses the one event of a one-event list, including a one-day event', () => {
    expect(eventDateRange([event('2027-03-24', '2027-03-24')])).toEqual({
      first: '2027-03-24',
      last: '2027-03-24',
    })
  })

  it('takes the earliest start and the latest end from different events, in any order', () => {
    const events = [
      event('2027-03-24', '2027-04-07'),
      event('2026-12-30', '2027-01-05', 'hardenOff'),
      event('2027-05-01', '2028-02-29', 'transplant'),
      event('2027-02-01', '2027-02-02', 'directSow'),
    ]
    expect(eventDateRange(events)).toEqual({ first: '2026-12-30', last: '2028-02-29' })
  })

  it('takes the latest end even when it belongs to an earlier-starting event', () => {
    const events = [event('2027-03-01', '2027-06-30'), event('2027-04-01', '2027-04-10')]
    expect(eventDateRange(events)).toEqual({ first: '2027-03-01', last: '2027-06-30' })
  })
})
