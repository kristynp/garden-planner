import { describe, expect, it } from 'vitest'
import type { PlantEventKind, ScheduleEvent } from './schedule'
import { taskKey } from './tasks'
import {
  addWeeksToStart,
  eventsInWeek,
  eventWeekRange,
  formatWeekRange,
  goToWeekLabel,
  groupWeekEvents,
  initialWeek,
  isDateInWeek,
  isWeekInRange,
  nextTodoWeek,
  weekEnd,
  weekHeading,
  weekNavBounds,
  weekAnnouncement,
  weekStart,
} from './week'

function event(
  start: string,
  end: string,
  plantId = 'tomato',
  kind: PlantEventKind = 'startIndoors',
): ScheduleEvent {
  return { plantId, kind, start, end }
}

const NONE = new Set<string>()

// The week of Sun Mar 21 – Sat Mar 27, 2027.
const WEEK = '2027-03-21'

describe('weekStart and weekEnd', () => {
  it('returns the same day for a Sunday and the Saturday six days later', () => {
    expect(weekStart('2027-03-21')).toBe('2027-03-21')
    expect(weekEnd('2027-03-21')).toBe('2027-03-27')
  })

  it('goes back to Sunday within the month', () => {
    expect(weekStart('2027-03-24')).toBe('2027-03-21')
    expect(weekStart('2027-03-27')).toBe('2027-03-21')
  })

  it('crosses a month boundary', () => {
    // Thu Apr 1, 2027.
    expect(weekStart('2027-04-01')).toBe('2027-03-28')
    expect(weekEnd('2027-03-28')).toBe('2027-04-03')
  })

  it('crosses a year boundary', () => {
    // Sat Jan 1, 2028.
    expect(weekStart('2028-01-01')).toBe('2027-12-26')
    expect(weekEnd('2027-12-26')).toBe('2028-01-01')
  })

  it('handles a leap day', () => {
    // Tue Feb 29, 2028.
    expect(weekStart('2028-02-29')).toBe('2028-02-27')
    expect(weekEnd('2028-02-27')).toBe('2028-03-04')
    // Sun Mar 5, 2028 starts a new week.
    expect(weekStart('2028-03-05')).toBe('2028-03-05')
  })

  it('adds whole weeks across a year end and rejects fractions', () => {
    expect(addWeeksToStart('2027-12-26', 1)).toBe('2028-01-02')
    expect(addWeeksToStart('2028-01-02', -1)).toBe('2027-12-26')
    expect(() => addWeeksToStart(WEEK, 0.5)).toThrow(/integer/)
  })

  it('checks whether a date is in a week, inclusive of both ends', () => {
    expect(isDateInWeek('2027-03-21', WEEK)).toBe(true)
    expect(isDateInWeek('2027-03-27', WEEK)).toBe(true)
    expect(isDateInWeek('2027-03-20', WEEK)).toBe(false)
    expect(isDateInWeek('2027-03-28', WEEK)).toBe(false)
  })
})

describe('formatWeekRange and weekHeading', () => {
  it('names the month once within a month', () => {
    expect(formatWeekRange('2027-03-21')).toBe('Mar 21 – 27, 2027')
  })

  it('names both months across a month boundary', () => {
    expect(formatWeekRange('2027-03-28')).toBe('Mar 28 – Apr 3, 2027')
  })

  it('names both years across a year boundary', () => {
    expect(formatWeekRange('2027-12-26')).toBe('Dec 26, 2027 – Jan 1, 2028')
  })

  it('handles the week holding a leap day', () => {
    expect(formatWeekRange('2028-02-27')).toBe('Feb 27 – Mar 4, 2028')
  })

  it('says "This week" in text when the week holds today', () => {
    expect(weekHeading(WEEK, '2027-03-24')).toBe('This week: Mar 21 – 27, 2027')
    expect(weekHeading(WEEK, '2027-03-27')).toBe('This week: Mar 21 – 27, 2027')
    expect(weekHeading(WEEK, '2027-03-28')).toBe('Week of Mar 21 – 27, 2027')
    expect(weekHeading('2027-12-26', '2026-12-04')).toBe('Week of Dec 26, 2027 – Jan 1, 2028')
  })

  it('words the navigation announcement and the jump button', () => {
    expect(weekAnnouncement(WEEK, '2027-03-21')).toBe('Showing this week: Mar 21 – 27, 2027')
    expect(weekAnnouncement(WEEK, '2027-03-20')).toBe('Showing week of Mar 21 – 27, 2027')
    expect(goToWeekLabel('2027-12-26')).toBe('Go to the week of Dec 26, 2027')
  })
})

describe('eventsInWeek and groupWeekEvents', () => {
  const startsSunday = event('2027-03-21', '2027-04-04', 'tomato')
  const startsMidweek = event('2027-03-24', '2027-04-07', 'pepper')
  const endsSaturday = event('2027-03-10', '2027-03-27', 'pea', 'directSow')
  const endsSunday = event('2027-03-10', '2027-03-21', 'spinach', 'directSow')
  const oneDay = event('2027-03-25', '2027-03-25', 'basil', 'hardenOff')
  const spansWeek = event('2027-03-14', '2027-04-03', 'carrot', 'directSow')
  const exactWeek = event('2027-03-21', '2027-03-27', 'lettuce')
  const before = event('2027-03-01', '2027-03-20', 'garlic', 'fallPlant')
  const after = event('2027-03-28', '2027-04-10', 'broccoli')

  it('keeps tasks overlapping the week, even by one day at either end, in input order', () => {
    const all = [before, endsSunday, spansWeek, startsSunday, exactWeek, oneDay, after]
    expect(eventsInWeek(all, WEEK)).toEqual([endsSunday, spansWeek, startsSunday, exactWeek, oneDay])
  })

  it('leaves out tasks that end the day before or start the day after', () => {
    expect(eventsInWeek([before, after], WEEK)).toEqual([])
    expect(groupWeekEvents([before, after], WEEK)).toEqual({
      starting: [],
      lastChance: [],
      stillOpen: [],
    })
  })

  it('puts a task starting on Sunday or midweek in Starting this week', () => {
    expect(groupWeekEvents([startsSunday, startsMidweek], WEEK).starting).toEqual([
      startsSunday,
      startsMidweek,
    ])
  })

  it('puts a one-day task and a task filling exactly the week in Starting this week', () => {
    expect(groupWeekEvents([exactWeek, oneDay], WEEK)).toEqual({
      starting: [exactWeek, oneDay],
      lastChance: [],
      stillOpen: [],
    })
  })

  it('puts a task that started earlier and ends on Saturday or Sunday in Last chance', () => {
    expect(groupWeekEvents([endsSunday, endsSaturday], WEEK)).toEqual({
      starting: [],
      lastChance: [endsSunday, endsSaturday],
      stillOpen: [],
    })
  })

  it('puts a task spanning past both ends of the week in Still open', () => {
    expect(groupWeekEvents([spansWeek], WEEK)).toEqual({
      starting: [],
      lastChance: [],
      stillOpen: [spansWeek],
    })
  })

  it('sorts a mixed week into all three groups', () => {
    const groups = groupWeekEvents(
      [before, spansWeek, endsSaturday, startsSunday, startsMidweek, after],
      WEEK,
    )
    expect(groups).toEqual({
      starting: [startsSunday, startsMidweek],
      lastChance: [endsSaturday],
      stillOpen: [spansWeek],
    })
  })

  it('works for a week across a year end', () => {
    const newYear = event('2028-01-01', '2028-01-14')
    const december = event('2027-12-01', '2027-12-28')
    expect(groupWeekEvents([december, newYear], '2027-12-26')).toEqual({
      starting: [newYear],
      lastChance: [december],
      stillOpen: [],
    })
  })
})

describe('week range and navigation bounds', () => {
  // Earliest start Wed Mar 10 (week of Mar 7); latest end Sat Apr 10 (week of Apr 4).
  const events = [event('2027-03-24', '2027-04-07'), event('2027-03-10', '2027-04-10', 'pea')]

  it('runs from the week of the earliest start to the week of the latest end', () => {
    expect(eventWeekRange(events)).toEqual({ first: '2027-03-07', last: '2027-04-04' })
    expect(eventWeekRange([])).toBeUndefined()
  })

  it('has no previous week at the first week and no next week at the last', () => {
    expect(weekNavBounds('2027-03-07', events)).toEqual({ hasPrevious: false, hasNext: true })
    expect(weekNavBounds('2027-03-21', events)).toEqual({ hasPrevious: true, hasNext: true })
    expect(weekNavBounds('2027-04-04', events)).toEqual({ hasPrevious: true, hasNext: false })
  })

  it('has neither for a one-week schedule or no events', () => {
    expect(weekNavBounds(WEEK, [event('2027-03-22', '2027-03-23')])).toEqual({
      hasPrevious: false,
      hasNext: false,
    })
    expect(weekNavBounds(WEEK, [])).toEqual({ hasPrevious: false, hasNext: false })
  })

  it('checks whether a week is in range', () => {
    expect(isWeekInRange('2027-03-07', events)).toBe(true)
    expect(isWeekInRange('2027-04-04', events)).toBe(true)
    expect(isWeekInRange('2027-02-28', events)).toBe(false)
    expect(isWeekInRange('2027-04-11', events)).toBe(false)
    expect(isWeekInRange(WEEK, [])).toBe(false)
  })
})

describe('initialWeek', () => {
  const early = event('2027-03-10', '2027-03-24', 'pepper')
  const late = event('2027-05-05', '2027-05-19', 'tomato', 'transplant')
  const events = [early, late]

  it("opens on today's week when a to-do task overlaps it", () => {
    expect(initialWeek(events, NONE, '2027-03-12')).toBe('2027-03-07')
  })

  it("opens on today's week when today is inside the schedule, even with no task that week", () => {
    // Apr 14 falls in the gap between the two tasks.
    expect(initialWeek(events, NONE, '2027-04-14')).toBe('2027-04-11')
  })

  it("opens on today's week when only a done task overlaps it but today is inside the range", () => {
    const done = new Set([taskKey(early)])
    expect(initialWeek(events, done, '2027-03-12')).toBe('2027-03-07')
  })

  it("opens on today's week when a to-do task overlaps it but today is just outside the range", () => {
    // Sun Mar 7 is before the first start (Wed Mar 10), but that task falls in the same week.
    expect(initialWeek(events, NONE, '2027-03-07')).toBe('2027-03-07')
  })

  it("skips today's week when only a done task overlaps it and today is outside the range", () => {
    const done = new Set([taskKey(early)])
    // Sun Mar 7 is before every task; the earliest to-do task starts May 5.
    expect(initialWeek(events, done, '2027-03-07')).toBe('2027-05-02')
  })

  it('opens on the week of the earliest to-do start when today is before the schedule', () => {
    expect(initialWeek(events, NONE, '2026-12-04')).toBe('2027-03-07')
    expect(initialWeek(events, new Set([taskKey(early)]), '2026-12-04')).toBe('2027-05-02')
  })

  it('opens on the week of the earliest to-do start when today is after the schedule', () => {
    expect(initialWeek(events, NONE, '2027-12-01')).toBe('2027-03-07')
  })

  it('opens on the week of the earliest task when all are done', () => {
    const done = new Set([taskKey(early), taskKey(late)])
    expect(initialWeek(events, done, '2026-12-04')).toBe('2027-03-07')
  })

  it("opens on today's week with no events", () => {
    expect(initialWeek([], NONE, '2027-01-01')).toBe('2026-12-27')
  })
})

describe('nextTodoWeek', () => {
  const early = event('2027-03-10', '2027-03-24', 'pepper')
  const late = event('2027-05-05', '2027-05-19', 'tomato', 'transplant')
  const later = event('2027-06-01', '2027-06-10', 'pea', 'directSow')

  it('finds the week of the next to-do task starting after the week', () => {
    expect(nextTodoWeek([early, late, later], NONE, '2027-04-11')).toBe('2027-05-02')
  })

  it('skips done tasks', () => {
    expect(nextTodoWeek([early, late, later], new Set([taskKey(late)]), '2027-04-11')).toBe(
      '2027-05-30',
    )
  })

  it('ignores tasks starting within or before the week', () => {
    expect(nextTodoWeek([early, late], NONE, '2027-05-02')).toBeUndefined()
    expect(nextTodoWeek([early], NONE, '2027-04-11')).toBeUndefined()
  })
})
