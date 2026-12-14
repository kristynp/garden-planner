import { describe, expect, it } from 'vitest'
import { PLANTS, type Plant } from './plants'
import {
  computeGardenSchedule,
  computeSchedule,
  type PlantEvent,
  type Settings,
} from './schedule'

function plant(id: string): Plant {
  const found = PLANTS.find((p) => p.id === id)
  if (!found) throw new Error(`no plant ${id}`)
  return found
}

function eventOf(events: PlantEvent[], kind: PlantEvent['kind']): PlantEvent | undefined {
  return events.find((e) => e.kind === kind)
}

const base: Settings = { lastFrost: '2026-05-05', firstFrost: '2026-10-15' }

describe('frost dates', () => {
  it('are used exactly as entered, with no adjustment', () => {
    const custom: Plant = { id: 'x', name: 'X', feeding: 'light', directSow: { from: 0, to: 0 }, fallPlant: { from: 0, to: 0 } }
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
      feeding: 'light',
      startIndoors: { from: -2, to: 0 },
      transplant: { from: 0, to: 3 },
      hardenOffDays: 1,
    }
    const { events } = computeSchedule(p, base)
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2026-04-21', end: '2026-05-05' })
    expect(eventOf(events, 'transplant')).toMatchObject({ start: '2026-05-05', end: '2026-05-26' })
  })

  it('handles a single-week range (from == to)', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', directSow: { from: -1, to: -1 } }
    expect(computeSchedule(p, base).events).toEqual([
      { plantId: 'x', kind: 'directSow', start: '2026-04-28', end: '2026-04-28' },
    ])
  })

  it('crosses a year boundary', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', startIndoors: { from: -10, to: -8 }, transplant: { from: 0, to: 1 } }
    const { events } = computeSchedule(p, { lastFrost: '2027-02-15' })
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2026-12-07', end: '2026-12-21' })
  })

  it('crosses a leap day', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', directSow: { from: -1, to: 1 } }
    const { events } = computeSchedule(p, { lastFrost: '2028-03-03' })
    expect(events[0]).toMatchObject({ start: '2028-02-25', end: '2028-03-10' })
  })

  it('rejects an inverted range', () => {
    const p: Plant = { id: 'bad', name: 'Bad', feeding: 'light', directSow: { from: 2, to: 1 } }
    expect(() => computeSchedule(p, base)).toThrow(/bad: directSow range/)
  })

  it('rejects fractional weeks', () => {
    const p: Plant = { id: 'bad', name: 'Bad', feeding: 'light', directSow: { from: 0.5, to: 1 } }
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
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', startIndoors: { from: -6, to: -4 }, transplant: { from: 0, to: 1 }, hardenOffDays: 7 }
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
    const indoorsOnly: Plant = { id: 'x', name: 'X', feeding: 'light', startIndoors: { from: -4, to: -2 } }
    expect(eventOf(computeSchedule(indoorsOnly, base).events, 'hardenOff')).toBeUndefined()
    const transplantOnly: Plant = { id: 'y', name: 'Y', feeding: 'light', transplant: { from: 1, to: 2 } }
    expect(eventOf(computeSchedule(transplantOnly, base).events, 'hardenOff')).toBeUndefined()
  })

  it.each([0, -3, 2.5])('rejects hardenOffDays %s', (bad) => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', startIndoors: { from: -6, to: -4 }, transplant: { from: 0, to: 1 }, hardenOffDays: bad }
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

describe('fall crops', () => {
  const settings: Settings = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }
  const fallKinds = (events: PlantEvent[]) => events.filter((e) => e.kind.startsWith('fall'))

  it('schedules broccoli started indoors, hardened off and transplanted, from the first frost', () => {
    const { events, warnings } = computeSchedule(plant('broccoli'), settings, true)
    expect(warnings).toEqual([])
    // Start 16 to 14 weeks before Oct 7; transplant 12 to 10 weeks before; harden off
    // the 7 days before the earliest transplant.
    expect(fallKinds(events)).toEqual([
      { plantId: 'broccoli', kind: 'fallStartIndoors', start: '2027-06-17', end: '2027-07-01' },
      { plantId: 'broccoli', kind: 'fallHardenOff', start: '2027-07-08', end: '2027-07-14' },
      { plantId: 'broccoli', kind: 'fallTransplant', start: '2027-07-15', end: '2027-07-29' },
    ])
    // The spring steps are still there, unchanged.
    expect(events.filter((e) => !e.kind.startsWith('fall')).map((e) => e.kind)).toEqual([
      'startIndoors',
      'hardenOff',
      'transplant',
    ])
  })

  it.each([
    ['lettuce', '2027-08-12', '2027-08-26'],
    ['spinach', '2027-08-26', '2027-09-09'],
    ['carrot', '2027-07-15', '2027-07-29'],
  ])('direct sows %s from %s to %s', (id, start, end) => {
    const { events } = computeSchedule(plant(id), settings, true)
    expect(fallKinds(events)).toEqual([{ plantId: id, kind: 'fallDirectSow', start, end }])
  })

  it('uses the first frost exactly as entered', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', fallCrop: { directSow: { from: 0, to: 0 } } }
    expect(computeSchedule(p, settings, true).events).toEqual([
      { plantId: 'x', kind: 'fallDirectSow', start: '2027-10-07', end: '2027-10-07' },
    ])
  })

  it('crosses a year boundary', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', fallCrop: { directSow: { from: -2, to: 0 } } }
    const yearEnd: Settings = { lastFrost: '2026-04-01', firstFrost: '2027-01-10' }
    const { events } = computeSchedule(p, yearEnd, true)
    expect(events).toEqual([
      { plantId: 'x', kind: 'fallDirectSow', start: '2026-12-27', end: '2027-01-10' },
    ])
  })

  it('lands on a leap day', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', fallCrop: { directSow: { from: -1, to: 0 } } }
    const leapYear: Settings = { lastFrost: '2027-04-01', firstFrost: '2028-03-07' }
    const { events } = computeSchedule(p, leapYear, true)
    expect(events[0]).toMatchObject({ start: '2028-02-29', end: '2028-03-07' })
  })

  it('hardens off across a month boundary', () => {
    // Transplant starts 12 weeks before Oct 26, on Aug 3, so hardening off starts in July.
    const lateFrost: Settings = { ...settings, firstFrost: '2027-10-26' }
    const { events } = computeSchedule(plant('broccoli'), lateFrost, true)
    expect(eventOf(events, 'fallTransplant')?.start).toBe('2027-08-03')
    expect(eventOf(events, 'fallHardenOff')).toMatchObject({
      start: '2027-07-27',
      end: '2027-08-02',
    })
  })

  it('has no harden-off step for a direct-sown fall crop', () => {
    const { events } = computeSchedule(plant('pea'), settings, true)
    expect(eventOf(events, 'fallHardenOff')).toBeUndefined()
  })

  it('adds nothing unless the plant opts in', () => {
    expect(fallKinds(computeSchedule(plant('lettuce'), settings).events)).toEqual([])
    expect(fallKinds(computeGardenSchedule([plant('lettuce')], settings).events)).toEqual([])
  })

  it('adds nothing (and no warning) for a plant without a fall crop', () => {
    const result = computeSchedule(plant('tomato'), { lastFrost: '2027-05-05' }, true)
    expect(fallKinds(result.events)).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('omits the fall crop and warns when the first frost is missing', () => {
    const result = computeGardenSchedule(
      [plant('broccoli'), plant('lettuce')],
      { lastFrost: '2027-05-05' },
      new Set(['broccoli', 'lettuce']),
    )
    expect(fallKinds(result.events)).toEqual([])
    expect(result.events.length).toBeGreaterThan(0)
    expect(result.warnings).toEqual([
      'Broccoli: fall crop skipped because no first fall frost date is set.',
      'Lettuce: fall crop skipped because no first fall frost date is set.',
    ])
  })

  it('rejects an inverted fall-crop range', () => {
    const p: Plant = { id: 'bad', name: 'Bad', feeding: 'light', fallCrop: { directSow: { from: -4, to: -6 } } }
    expect(() => computeSchedule(p, settings, true)).toThrow(/bad: fallDirectSow range/)
  })

  it('gives main steps only to plants in mainPlantIds, when given', () => {
    const plants = [plant('lettuce'), plant('pea'), plant('garlic')]
    const result = computeGardenSchedule(
      plants,
      settings,
      new Set(['lettuce', 'pea']),
      new Set(['pea', 'garlic']),
    )
    const steps = result.events.map((e) => `${e.plantId}/${e.kind}`).sort()
    expect(steps).toEqual([
      'garlic/fallPlant',
      'lettuce/fallDirectSow',
      'pea/directSow',
      'pea/fallDirectSow',
    ])
  })

  it('schedules nothing for a plant in neither set', () => {
    const result = computeGardenSchedule([plant('lettuce')], settings, new Set(), new Set())
    expect(result).toEqual({ events: [], warnings: [] })
  })

  it('only gives fall crops to the plants in the set', () => {
    const plants = [plant('lettuce'), plant('pea')]
    const result = computeGardenSchedule(plants, settings, new Set(['pea']))
    const steps = fallKinds(result.events).map((e) => `${e.plantId}/${e.kind}`)
    expect(steps).toEqual(['pea/fallDirectSow'])
  })

  it('schedules every catalog fall crop with valid, sorted ranges', () => {
    const all = new Set(PLANTS.map((p) => p.id))
    const result = computeGardenSchedule(PLANTS, settings, all)
    expect(result.warnings).toEqual([])
    const { events } = result
    expect(events.every((e, i) => i === 0 || events[i - 1].start <= e.start)).toBe(true)
    for (const e of result.events) expect(e.start <= e.end).toBe(true)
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

describe('winter savory', () => {
  it('starts indoors 10 to 6 weeks before last frost and transplants 1 to 2 weeks after', () => {
    const result = computeSchedule(plant('winter-savory'), { lastFrost: '2027-05-05' })
    expect(result.warnings).toEqual([])
    expect(result.events).toEqual([
      { plantId: 'winter-savory', kind: 'startIndoors', start: '2027-02-24', end: '2027-03-24' },
      { plantId: 'winter-savory', kind: 'hardenOff', start: '2027-05-02', end: '2027-05-11' },
      { plantId: 'winter-savory', kind: 'transplant', start: '2027-05-12', end: '2027-05-19' },
    ])
  })

  it('lands on a leap day', () => {
    const { events } = computeSchedule(plant('winter-savory'), { lastFrost: '2028-05-09' })
    expect(eventOf(events, 'startIndoors')).toMatchObject({ start: '2028-02-29', end: '2028-03-28' })
  })

  it('has no direct sow and no fall crop', () => {
    const savory = plant('winter-savory')
    expect(savory.feeding).toBe('light')
    expect(savory.directSow).toBeUndefined()
    expect(savory.fallCrop).toBeUndefined()
  })
})

describe('sorting', () => {
  function isSorted(events: PlantEvent[]): boolean {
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
