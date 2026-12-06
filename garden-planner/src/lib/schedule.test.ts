import { describe, expect, it } from 'vitest'
import { PLANTS, type Plant } from './plants'
import {
  computeGardenSchedule,
  computeSchedule,
  type ScheduleEvent,
  type Settings,
} from './schedule'

function plant(id: string): Plant {
  const found = PLANTS.find((p) => p.id === id)
  if (!found) throw new Error(`no plant ${id}`)
  return found
}

function eventOf(events: ScheduleEvent[], kind: ScheduleEvent['kind']): ScheduleEvent | undefined {
  return events.find((e) => e.kind === kind)
}

const base: Settings = { lastFrost: '2026-05-05', firstFrost: '2026-10-15' }

describe('frost dates', () => {
  it('are used exactly as entered, with no adjustment', () => {
    const custom: Plant = { id: 'x', name: 'X', directSow: { from: 0, to: 0 }, fallPlant: { from: 0, to: 0 } }
    const { events } = computeSchedule(custom, base)
    expect(eventOf(events, 'directSow')).toMatchObject({ start: '2026-05-05', end: '2026-05-05' })
    expect(eventOf(events, 'fallPlant')).toMatchObject({ start: '2026-10-15', end: '2026-10-15' })
  })

  it('rejects bad settings even for an empty plant list', () => {
    expect(() => computeGardenSchedule([], { lastFrost: 'bad' })).toThrow(/Invalid date/)
    expect(() => computeGardenSchedule([], { lastFrost: '2026-05-05', firstFrost: '2026-02-30' })).toThrow(
      /Invalid date/,
    )
  })

  it('rejects invalid frost dates', () => {
    expect(() => computeSchedule(plant('tomato'), { ...base, lastFrost: '2026-02-30' })).toThrow(
      /Invalid date/,
    )
    expect(() => computeSchedule(plant('garlic'), { ...base, firstFrost: '2026-13-01' })).toThrow(
      /Invalid date/,
    )
  })
})

describe('week range conversion', () => {
  it('maps negative, zero and positive weeks from the entered frost', () => {
    const p: Plant = {
      id: 'x',
      name: 'X',
      startIndoors: { from: -2, to: 0 },
      transplant: { from: 0, to: 3 },
      hardenOffDays: 1,
    }
    const { events } = computeSchedule(p, base)
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2026-04-21', end: '2026-05-05' })
    expect(eventOf(events, 'transplant')).toMatchObject({ start: '2026-05-05', end: '2026-05-26' })
  })

  it('handles a single-week range (from == to)', () => {
    const p: Plant = { id: 'x', name: 'X', directSow: { from: -1, to: -1 } }
    expect(computeSchedule(p, base).events).toEqual([
      { plantId: 'x', kind: 'directSow', start: '2026-04-28', end: '2026-04-28' },
    ])
  })

  it('crosses a year boundary', () => {
    const p: Plant = { id: 'x', name: 'X', startIndoors: { from: -10, to: -8 }, transplant: { from: 0, to: 1 } }
    const { events } = computeSchedule(p, { lastFrost: '2027-02-15' })
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2026-12-07', end: '2026-12-21' })
  })

  it('crosses a leap day', () => {
    const p: Plant = { id: 'x', name: 'X', directSow: { from: -1, to: 1 } }
    const { events } = computeSchedule(p, { lastFrost: '2028-03-03' })
    expect(events[0]).toMatchObject({ start: '2028-02-25', end: '2028-03-10' })
  })

  it('rejects an inverted range', () => {
    const p: Plant = { id: 'bad', name: 'Bad', directSow: { from: 2, to: 1 } }
    expect(() => computeSchedule(p, base)).toThrow(/bad: directSow range/)
  })

  it('rejects fractional weeks', () => {
    const p: Plant = { id: 'bad', name: 'Bad', directSow: { from: 0.5, to: 1 } }
    expect(() => computeSchedule(p, base)).toThrow(/integers/)
  })
})

describe('hardening off', () => {
  it('runs the default 10 days ending the day before the earliest transplant', () => {
    const { events } = computeSchedule(plant('pepper'), base)
    // transplant +2 weeks from 2026-05-05 = 2026-05-19
    expect(eventOf(events, 'transplant')?.start).toBe('2026-05-19')
    expect(eventOf(events, 'hardenOff')).toEqual({
      plantId: 'pepper',
      kind: 'hardenOff',
      start: '2026-05-09',
      end: '2026-05-18',
    })
  })

  it('respects a custom hardenOffDays', () => {
    const p: Plant = { id: 'x', name: 'X', startIndoors: { from: -6, to: -4 }, transplant: { from: 0, to: 1 }, hardenOffDays: 7 }
    expect(eventOf(computeSchedule(p, base).events, 'hardenOff')).toMatchObject({
      start: '2026-04-28',
      end: '2026-05-04',
    })
  })

  it('crosses a month boundary', () => {
    const { events } = computeSchedule(plant('tomato'), { lastFrost: '2026-04-27' })
    // transplant starts 2026-05-04
    expect(eventOf(events, 'hardenOff')).toMatchObject({ start: '2026-04-24', end: '2026-05-03' })
  })

  it('is omitted without startIndoors or without transplant', () => {
    expect(eventOf(computeSchedule(plant('bush-bean'), base).events, 'hardenOff')).toBeUndefined()
    const indoorsOnly: Plant = { id: 'x', name: 'X', startIndoors: { from: -4, to: -2 } }
    expect(eventOf(computeSchedule(indoorsOnly, base).events, 'hardenOff')).toBeUndefined()
    const transplantOnly: Plant = { id: 'y', name: 'Y', transplant: { from: 1, to: 2 } }
    expect(eventOf(computeSchedule(transplantOnly, base).events, 'hardenOff')).toBeUndefined()
  })

  it.each([0, -3, 2.5])('rejects hardenOffDays %s', (bad) => {
    const p: Plant = { id: 'x', name: 'X', startIndoors: { from: -6, to: -4 }, transplant: { from: 0, to: 1 }, hardenOffDays: bad }
    expect(() => computeSchedule(p, base)).toThrow(/hardenOffDays/)
  })
})

describe('garlic (fall planting)', () => {
  it('schedules from the entered first frost when set', () => {
    const result = computeSchedule(plant('garlic'), base)
    expect(result.warnings).toEqual([])
    // first frost 2026-10-15; 0..+3 weeks, crossing into November
    expect(result.events).toEqual([
      { plantId: 'garlic', kind: 'fallPlant', start: '2026-10-15', end: '2026-11-05' },
    ])
  })

  it('plants 2027-10-05 to 2027-10-26 from a 2027-10-05 first frost', () => {
    const result = computeSchedule(plant('garlic'), { lastFrost: '2027-05-05', firstFrost: '2027-10-05' })
    expect(result.events).toEqual([
      { plantId: 'garlic', kind: 'fallPlant', start: '2027-10-05', end: '2027-10-26' },
    ])
  })

  it('omits the event and warns when firstFrost is missing', () => {
    const result = computeSchedule(plant('garlic'), { lastFrost: '2026-05-05' })
    expect(result.events).toEqual([])
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toMatch(/Garlic/)
    expect(result.warnings[0]).toMatch(/first fall frost/)
  })
})

describe('frost date order warning', () => {
  const tomato = () => plant('tomato')

  it.each(['2026-05-05', '2026-03-01'])('warns when firstFrost %s is on or before lastFrost', (firstFrost) => {
    const settings: Settings = { lastFrost: '2026-05-05', firstFrost }
    const single = computeSchedule(tomato(), settings)
    expect(single.warnings).toHaveLength(1)
    expect(single.warnings[0]).toMatch(/First fall frost .* on or before last spring frost/)
    expect(single.events).toHaveLength(3)

    const garden = computeGardenSchedule([tomato(), plant('pepper')], settings)
    expect(garden.warnings).toHaveLength(1)
    expect(computeGardenSchedule([], settings).warnings).toHaveLength(1)
  })

  it('does not warn when first frost is the day after last frost', () => {
    const settings: Settings = { lastFrost: '2026-05-05', firstFrost: '2026-05-06' }
    expect(computeSchedule(tomato(), settings).warnings).toEqual([])
  })

  it('does not warn without firstFrost or with normal dates', () => {
    expect(computeSchedule(tomato(), { lastFrost: '2026-05-05' }).warnings).toEqual([])
    expect(computeSchedule(tomato(), base).warnings).toEqual([])
  })
})

describe('worked example', () => {
  it('tomato with lastFrost 2027-05-05, used as entered', () => {
    const settings: Settings = { lastFrost: '2027-05-05' }
    const result = computeSchedule(plant('tomato'), settings)
    expect(result.warnings).toEqual([])
    // Start indoors 8 to 6 weeks before May 5; transplant 1 to 2 weeks after;
    // harden off the 10 days before the earliest transplant.
    expect(result.events).toEqual([
      { plantId: 'tomato', kind: 'startIndoors', start: '2027-03-10', end: '2027-03-24' },
      { plantId: 'tomato', kind: 'hardenOff', start: '2027-05-02', end: '2027-05-11' },
      { plantId: 'tomato', kind: 'transplant', start: '2027-05-12', end: '2027-05-19' },
    ])
  })
})

describe('sorting', () => {
  function isSorted(events: ScheduleEvent[]): boolean {
    return events.every((e, i) => i === 0 || events[i - 1].start <= e.start)
  }

  it('sorts a single plant by start date even when catalog order differs', () => {
    // lettuce: startIndoors 03-24, hardenOff 04-04, directSow 04-07, transplant 04-14
    const { events } = computeSchedule(plant('lettuce'), base)
    expect(events.map((e) => e.kind)).toEqual(['startIndoors', 'hardenOff', 'directSow', 'transplant'])
    expect(isSorted(events)).toBe(true)
  })

  it('breaks same-day ties by event kind', () => {
    // cucumber transplant and directSow both start +1 week
    const { events } = computeSchedule(plant('cucumber'), base)
    expect(events.map((e) => e.kind)).toEqual(['startIndoors', 'hardenOff', 'transplant', 'directSow'])
  })

  it('merges multiple plants sorted by start date and combines warnings', () => {
    const settings: Settings = { lastFrost: '2026-05-05' }
    const plants = [plant('tomato'), plant('garlic'), plant('pea'), plant('pepper')]
    const result = computeGardenSchedule(plants, settings)
    expect(isSorted(result.events)).toBe(true)
    expect(result.events[0]).toMatchObject({ plantId: 'pepper', kind: 'startIndoors' })
    expect(result.events.filter((e) => e.plantId === 'tomato')).toHaveLength(3)
    expect(result.events.filter((e) => e.plantId === 'garlic')).toHaveLength(0)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toMatch(/Garlic/)
  })

  it('keeps plant input order for identical start date and kind', () => {
    const result = computeGardenSchedule([plant('pepper'), plant('eggplant')], base)
    const first = result.events.filter((e) => e.kind === 'startIndoors').map((e) => e.plantId)
    expect(first).toEqual(['pepper', 'eggplant'])
    const reversed = computeGardenSchedule([plant('eggplant'), plant('pepper')], base)
    expect(reversed.events.filter((e) => e.kind === 'startIndoors').map((e) => e.plantId)).toEqual([
      'eggplant',
      'pepper',
    ])
  })

  it('schedules the whole catalog with valid ranges', () => {
    const result = computeGardenSchedule(PLANTS, base)
    expect(result.warnings).toEqual([])
    expect(isSorted(result.events)).toBe(true)
    for (const e of result.events) expect(e.start <= e.end).toBe(true)
  })

  it('returns an empty schedule for no plants', () => {
    expect(computeGardenSchedule([], base)).toEqual({ events: [], warnings: [] })
  })
})
