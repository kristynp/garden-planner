import { describe, expect, it } from 'vitest'
import { PLANTS, type Plant } from './plants'
import {
  computeGardenSchedule,
  computeSchedule,
  DEFAULT_SAFETY_BUFFER_DAYS,
  effectiveFirstFrost,
  effectiveLastFrost,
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

const noBuffer: Settings = { lastFrost: '2026-05-05', firstFrost: '2026-10-15', safetyBufferDays: 0 }
const buffer14: Settings = { ...noBuffer, safetyBufferDays: 14 }

describe('safety buffer', () => {
  it('defaults to 14 days', () => {
    expect(DEFAULT_SAFETY_BUFFER_DAYS).toBe(14)
  })

  it('leaves frost dates unchanged with 0 buffer', () => {
    expect(effectiveLastFrost(noBuffer)).toBe('2026-05-05')
    expect(effectiveFirstFrost(noBuffer)).toBe('2026-10-15')
  })

  it('moves last frost later and first frost earlier with 14 buffer', () => {
    expect(effectiveLastFrost(buffer14)).toBe('2026-05-19')
    expect(effectiveFirstFrost(buffer14)).toBe('2026-10-01')
  })

  it('returns undefined first frost when not set', () => {
    expect(effectiveFirstFrost({ lastFrost: '2026-05-05', safetyBufferDays: 14 })).toBeUndefined()
  })

  it('is applied exactly once in computed events', () => {
    const custom: Plant = { id: 'x', name: 'X', directSow: { from: 0, to: 0 }, fallPlant: { from: 0, to: 0 } }
    const zero = computeSchedule(custom, noBuffer).events
    expect(eventOf(zero, 'directSow')).toMatchObject({ start: '2026-05-05', end: '2026-05-05' })
    expect(eventOf(zero, 'fallPlant')).toMatchObject({ start: '2026-10-15', end: '2026-10-15' })

    const fourteen = computeSchedule(custom, buffer14).events
    expect(eventOf(fourteen, 'directSow')).toMatchObject({ start: '2026-05-19', end: '2026-05-19' })
    expect(eventOf(fourteen, 'fallPlant')).toMatchObject({ start: '2026-10-01', end: '2026-10-01' })
  })

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects buffer %s', (bad) => {
    const settings = { ...noBuffer, safetyBufferDays: bad }
    expect(() => computeSchedule(plant('tomato'), settings)).toThrow(/safetyBufferDays/)
    expect(() => computeGardenSchedule(PLANTS, settings)).toThrow(/safetyBufferDays/)
  })

  it('rejects bad settings even for an empty plant list', () => {
    expect(() => computeGardenSchedule([], { lastFrost: 'bad', safetyBufferDays: 0 })).toThrow(/Invalid date/)
    expect(() => computeGardenSchedule([], { lastFrost: '2026-05-05', safetyBufferDays: -1 })).toThrow(
      /safetyBufferDays/,
    )
    expect(() =>
      computeGardenSchedule([], { lastFrost: '2026-05-05', firstFrost: '2026-02-30', safetyBufferDays: 0 }),
    ).toThrow(/Invalid date/)
  })

  it('rejects invalid frost dates', () => {
    expect(() => computeSchedule(plant('tomato'), { ...noBuffer, lastFrost: '2026-02-30' })).toThrow(
      /Invalid date/,
    )
    expect(() => computeSchedule(plant('garlic'), { ...noBuffer, firstFrost: '2026-13-01' })).toThrow(
      /Invalid date/,
    )
  })
})

describe('week range conversion', () => {
  it('maps negative, zero and positive weeks from the effective frost', () => {
    const p: Plant = {
      id: 'x',
      name: 'X',
      startIndoors: { from: -2, to: 0 },
      transplant: { from: 0, to: 3 },
      hardenOffDays: 1,
    }
    const { events } = computeSchedule(p, noBuffer)
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2026-04-21', end: '2026-05-05' })
    expect(eventOf(events, 'transplant')).toMatchObject({ start: '2026-05-05', end: '2026-05-26' })
  })

  it('handles a single-week range (from == to)', () => {
    const p: Plant = { id: 'x', name: 'X', directSow: { from: -1, to: -1 } }
    expect(computeSchedule(p, noBuffer).events).toEqual([
      { plantId: 'x', kind: 'directSow', start: '2026-04-28', end: '2026-04-28' },
    ])
  })

  it('crosses a year boundary', () => {
    const p: Plant = { id: 'x', name: 'X', startIndoors: { from: -10, to: -8 }, transplant: { from: 0, to: 1 } }
    const { events } = computeSchedule(p, { lastFrost: '2027-02-15', safetyBufferDays: 0 })
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2026-12-07', end: '2026-12-21' })
  })

  it('crosses a leap day', () => {
    const p: Plant = { id: 'x', name: 'X', directSow: { from: -1, to: 1 } }
    const { events } = computeSchedule(p, { lastFrost: '2028-03-03', safetyBufferDays: 0 })
    expect(events[0]).toMatchObject({ start: '2028-02-25', end: '2028-03-10' })
  })

  it('rejects an inverted range', () => {
    const p: Plant = { id: 'bad', name: 'Bad', directSow: { from: 2, to: 1 } }
    expect(() => computeSchedule(p, noBuffer)).toThrow(/bad: directSow range/)
  })

  it('rejects fractional weeks', () => {
    const p: Plant = { id: 'bad', name: 'Bad', directSow: { from: 0.5, to: 1 } }
    expect(() => computeSchedule(p, noBuffer)).toThrow(/integers/)
  })
})

describe('hardening off', () => {
  it('runs the default 10 days ending the day before the earliest transplant', () => {
    const { events } = computeSchedule(plant('pepper'), noBuffer)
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
    expect(eventOf(computeSchedule(p, noBuffer).events, 'hardenOff')).toMatchObject({
      start: '2026-04-28',
      end: '2026-05-04',
    })
  })

  it('crosses a month boundary', () => {
    const { events } = computeSchedule(plant('tomato'), { lastFrost: '2026-04-27', safetyBufferDays: 0 })
    // transplant starts 2026-05-04
    expect(eventOf(events, 'hardenOff')).toMatchObject({ start: '2026-04-24', end: '2026-05-03' })
  })

  it('is omitted without startIndoors or without transplant', () => {
    expect(eventOf(computeSchedule(plant('bush-bean'), noBuffer).events, 'hardenOff')).toBeUndefined()
    const indoorsOnly: Plant = { id: 'x', name: 'X', startIndoors: { from: -4, to: -2 } }
    expect(eventOf(computeSchedule(indoorsOnly, noBuffer).events, 'hardenOff')).toBeUndefined()
    const transplantOnly: Plant = { id: 'y', name: 'Y', transplant: { from: 1, to: 2 } }
    expect(eventOf(computeSchedule(transplantOnly, noBuffer).events, 'hardenOff')).toBeUndefined()
  })

  it.each([0, -3, 2.5])('rejects hardenOffDays %s', (bad) => {
    const p: Plant = { id: 'x', name: 'X', startIndoors: { from: -6, to: -4 }, transplant: { from: 0, to: 1 }, hardenOffDays: bad }
    expect(() => computeSchedule(p, noBuffer)).toThrow(/hardenOffDays/)
  })
})

describe('garlic (fall planting)', () => {
  it('schedules from the effective first frost when set', () => {
    const result = computeSchedule(plant('garlic'), buffer14)
    expect(result.warnings).toEqual([])
    // effective first frost 2026-10-01; 0..+3 weeks
    expect(result.events).toEqual([
      { plantId: 'garlic', kind: 'fallPlant', start: '2026-10-01', end: '2026-10-22' },
    ])
  })

  it('omits the event and warns when firstFrost is missing', () => {
    const result = computeSchedule(plant('garlic'), { lastFrost: '2026-05-05', safetyBufferDays: 14 })
    expect(result.events).toEqual([])
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toMatch(/Garlic/)
    expect(result.warnings[0]).toMatch(/first fall frost/)
  })
})

describe('frost date order warning', () => {
  const tomato = () => plant('tomato')

  it.each(['2026-05-05', '2026-03-01'])('warns when firstFrost %s is on or before lastFrost', (firstFrost) => {
    const settings: Settings = { lastFrost: '2026-05-05', firstFrost, safetyBufferDays: 14 }
    const single = computeSchedule(tomato(), settings)
    expect(single.warnings).toHaveLength(1)
    expect(single.warnings[0]).toMatch(/First fall frost .* on or before last spring frost/)
    expect(single.events).toHaveLength(3)

    const garden = computeGardenSchedule([tomato(), plant('pepper')], settings)
    expect(garden.warnings).toHaveLength(1)
    expect(computeGardenSchedule([], settings).warnings).toHaveLength(1)
  })

  it('compares dates as entered, before the buffer', () => {
    // Buffered dates cross (spring 05-19, fall 05-06), but the entered dates are in order.
    const settings: Settings = { lastFrost: '2026-05-05', firstFrost: '2026-05-20', safetyBufferDays: 14 }
    expect(computeSchedule(tomato(), settings).warnings).toEqual([])
  })

  it('does not warn without firstFrost or with normal dates', () => {
    expect(computeSchedule(tomato(), { lastFrost: '2026-05-05', safetyBufferDays: 14 }).warnings).toEqual([])
    expect(computeSchedule(tomato(), buffer14).warnings).toEqual([])
  })
})

describe('worked example', () => {
  it('tomato with lastFrost 2026-05-05 and 14-day buffer', () => {
    const settings: Settings = { lastFrost: '2026-05-05', safetyBufferDays: 14 }
    expect(effectiveLastFrost(settings)).toBe('2026-05-19')
    const result = computeSchedule(plant('tomato'), settings)
    expect(result.warnings).toEqual([])
    expect(result.events).toEqual([
      { plantId: 'tomato', kind: 'startIndoors', start: '2026-03-24', end: '2026-04-07' },
      { plantId: 'tomato', kind: 'hardenOff', start: '2026-05-16', end: '2026-05-25' },
      { plantId: 'tomato', kind: 'transplant', start: '2026-05-26', end: '2026-06-02' },
    ])
  })
})

describe('sorting', () => {
  function isSorted(events: ScheduleEvent[]): boolean {
    return events.every((e, i) => i === 0 || events[i - 1].start <= e.start)
  }

  it('sorts a single plant by start date even when catalog order differs', () => {
    // lettuce (0 buffer): startIndoors 03-24, hardenOff 04-04, directSow 04-07, transplant 04-14
    const { events } = computeSchedule(plant('lettuce'), noBuffer)
    expect(events.map((e) => e.kind)).toEqual(['startIndoors', 'hardenOff', 'directSow', 'transplant'])
    expect(isSorted(events)).toBe(true)
  })

  it('breaks same-day ties by event kind', () => {
    // cucumber transplant and directSow both start +1 week
    const { events } = computeSchedule(plant('cucumber'), noBuffer)
    expect(events.map((e) => e.kind)).toEqual(['startIndoors', 'hardenOff', 'transplant', 'directSow'])
  })

  it('merges multiple plants sorted by start date and combines warnings', () => {
    const settings: Settings = { lastFrost: '2026-05-05', safetyBufferDays: 14 }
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
    const result = computeGardenSchedule([plant('pepper'), plant('eggplant')], noBuffer)
    const first = result.events.filter((e) => e.kind === 'startIndoors').map((e) => e.plantId)
    expect(first).toEqual(['pepper', 'eggplant'])
    const reversed = computeGardenSchedule([plant('eggplant'), plant('pepper')], noBuffer)
    expect(reversed.events.filter((e) => e.kind === 'startIndoors').map((e) => e.plantId)).toEqual([
      'eggplant',
      'pepper',
    ])
  })

  it('schedules the whole catalog with valid ranges', () => {
    const result = computeGardenSchedule(PLANTS, buffer14)
    expect(result.warnings).toEqual([])
    expect(isSorted(result.events)).toBe(true)
    for (const e of result.events) expect(e.start <= e.end).toBe(true)
  })

  it('returns an empty schedule for no plants', () => {
    expect(computeGardenSchedule([], noBuffer)).toEqual({ events: [], warnings: [] })
  })
})
