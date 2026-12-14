import { describe, expect, it } from 'vitest'
import {
  defaultFertilizeSettings,
  fertilizeDates,
  fertilizeEvents,
  fertilizeStopDate,
  fertilizeTips,
  isValidFertilizeWeeks,
  parseFertilizeWeeks,
} from './fertilize'
import { PLANTS, type Plant } from './plants'

function plants(...ids: string[]): Plant[] {
  return ids.map((id) => {
    const found = PLANTS.find((p) => p.id === id)
    if (!found) throw new Error(`no plant ${id}`)
    return found
  })
}

const INTRO = 'Mix liquid feed at half strength unless the label says otherwise.'

describe('defaultFertilizeSettings', () => {
  it('is on, every 2 weeks, and a fresh object each time', () => {
    const a = defaultFertilizeSettings()
    expect(a).toEqual({ enabled: true, everyWeeks: 2 })
    a.everyWeeks = 5
    expect(defaultFertilizeSettings().everyWeeks).toBe(2)
  })
})

describe('isValidFertilizeWeeks / parseFertilizeWeeks', () => {
  it.each([1, 2, 8])('accepts %j', (weeks) => {
    expect(isValidFertilizeWeeks(weeks)).toBe(true)
    expect(parseFertilizeWeeks(String(weeks))).toBe(weeks)
  })

  it.each([0, 9, -1, 1.5, Number.NaN, '2', undefined])('rejects %j', (weeks) => {
    expect(isValidFertilizeWeeks(weeks)).toBe(false)
  })

  it.each(['', ' ', '0', '9', '10', '1.5', '2.0', '-2', 'two', '1e1'])('rejects the text %j', (text) => {
    expect(parseFertilizeWeeks(text)).toBeUndefined()
  })

  it('ignores surrounding spaces and leading zeros', () => {
    expect(parseFertilizeWeeks(' 3 ')).toBe(3)
    expect(parseFertilizeWeeks('04')).toBe(4)
  })
})

describe('fertilizeStopDate', () => {
  it('is 6 weeks before the first fall frost, as entered', () => {
    expect(fertilizeStopDate('2027-05-05', '2027-10-07')).toBe('2027-08-26')
  })

  it('crosses a month boundary backwards', () => {
    expect(fertilizeStopDate('2027-05-05', '2027-10-01')).toBe('2027-08-20')
  })

  it('is August 31 of the last frost year without a first fall frost', () => {
    expect(fertilizeStopDate('2027-05-05')).toBe('2027-08-31')
    expect(fertilizeStopDate('0999-04-01')).toBe('0999-08-31')
  })

  it('counts back across a leap day', () => {
    // 2028 is a leap year: 6 weeks before Apr 10 is Feb 28.
    expect(fertilizeStopDate('2028-01-01', '2028-04-10')).toBe('2028-02-28')
  })
})

describe('fertilizeDates', () => {
  it('starts on the last frost and repeats every 2 weeks to Aug 31 by default', () => {
    expect(fertilizeDates('2027-05-19', undefined, 2)).toEqual([
      '2027-05-19',
      '2027-06-02',
      '2027-06-16',
      '2027-06-30',
      '2027-07-14',
      '2027-07-28',
      '2027-08-11',
      '2027-08-25',
    ])
  })

  it('uses a custom interval', () => {
    expect(fertilizeDates('2027-05-19', undefined, 3)).toEqual([
      '2027-05-19',
      '2027-06-09',
      '2027-06-30',
      '2027-07-21',
      '2027-08-11',
    ])
  })

  it('stops 6 weeks before the first fall frost when one is set', () => {
    // Stop date: 2027-10-07 minus 6 weeks = 2027-08-26.
    expect(fertilizeDates('2027-05-19', '2027-10-07', 4)).toEqual([
      '2027-05-19',
      '2027-06-16',
      '2027-07-14',
      '2027-08-11',
    ])
  })

  it('can run past August 31 when the first fall frost is late', () => {
    // Stop date: 2027-11-11 minus 6 weeks = 2027-09-30.
    expect(fertilizeDates('2027-08-04', '2027-11-11', 8)).toEqual(['2027-08-04', '2027-09-29'])
  })

  it('includes a reminder that falls exactly on the stop date', () => {
    expect(fertilizeDates('2027-08-03', undefined, 4)).toEqual(['2027-08-03', '2027-08-31'])
    // And just one when the stop date is the last frost itself.
    expect(fertilizeDates('2027-05-05', '2027-06-16', 1)).toEqual(['2027-05-05'])
  })

  it('weekly (the minimum interval) fills every week', () => {
    expect(fertilizeDates('2027-08-10', undefined, 1)).toEqual([
      '2027-08-10',
      '2027-08-17',
      '2027-08-24',
      '2027-08-31',
    ])
  })

  it('every 8 weeks (the maximum interval)', () => {
    expect(fertilizeDates('2027-04-01', undefined, 8)).toEqual(['2027-04-01', '2027-05-27', '2027-07-22'])
  })

  it('gives none when the stop date is before the start', () => {
    expect(fertilizeDates('2027-09-15', undefined, 2)).toEqual([])
    expect(fertilizeDates('2027-05-05', '2027-06-15', 2)).toEqual([])
  })

  it('crosses month ends and a leap day without shifting', () => {
    expect(fertilizeDates('2028-02-15', '2028-04-25', 2)).toEqual(['2028-02-15', '2028-02-29', '2028-03-14'])
  })

  it('runs into the next year when the first fall frost is early next year', () => {
    // A southern garden: last frost in late summer, first frost the following spring.
    expect(fertilizeDates('2027-12-20', '2028-02-14', 2)).toEqual(['2027-12-20', '2028-01-03'])
  })

  it('throws on an interval outside 1 to 8 or a bad date', () => {
    expect(() => fertilizeDates('2027-05-05', undefined, 0)).toThrow(/everyWeeks/)
    expect(() => fertilizeDates('2027-05-05', undefined, 9)).toThrow(/everyWeeks/)
    expect(() => fertilizeDates('2027-05-05', undefined, 1.5)).toThrow(/everyWeeks/)
    expect(() => fertilizeDates('2027-02-30', undefined, 2)).toThrow(/Invalid date/)
    expect(() => fertilizeDates('2027-05-05', '2027-13-01', 2)).toThrow(/Invalid date/)
  })
})

describe('fertilizeTips', () => {
  it('lists heavy and light feeders alphabetically by display name', () => {
    expect(fertilizeTips(plants('zucchini', 'carrot', 'tomato', 'bush-bean', 'cucumber'))).toBe(
      `${INTRO} Heavy feeders, give these the most: Cucumber, Tomato, Zucchini. Go light or skip: Bush bean, Carrot.`,
    )
  })

  it('leaves out moderate feeders', () => {
    expect(fertilizeTips(plants('tomato', 'lettuce', 'basil', 'pea'))).toBe(
      `${INTRO} Heavy feeders, give these the most: Tomato. Go light or skip: Pea.`,
    )
  })

  it('omits the heavy sentence when there are no heavy feeders', () => {
    expect(fertilizeTips(plants('pea', 'lettuce'))).toBe(`${INTRO} Go light or skip: Pea.`)
  })

  it('omits the light sentence when there are no light feeders', () => {
    expect(fertilizeTips(plants('pepper', 'spinach'))).toBe(
      `${INTRO} Heavy feeders, give these the most: Pepper.`,
    )
  })

  it('is just the first sentence for only moderate feeders or no plants', () => {
    expect(fertilizeTips(plants('basil', 'bok-choy'))).toBe(INTRO)
    expect(fertilizeTips([])).toBe(INTRO)
  })

  it('lists winter savory with the light feeders', () => {
    expect(fertilizeTips(plants('winter-savory', 'tomato', 'carrot'))).toBe(
      `${INTRO} Heavy feeders, give these the most: Tomato. Go light or skip: Carrot, Winter savory.`,
    )
  })

  it('uses full display names', () => {
    expect(fertilizeTips(plants('bottle-gourd', 'broad-bean', 'foxtail-lily'))).toBe(
      `${INTRO} Heavy feeders, give these the most: Bottle gourd (birdhouse/hard-shell). Go light or skip: Broad bean (fava), Foxtail lily (Eremurus).`,
    )
  })
})

describe('fertilizeEvents', () => {
  const settings = { lastFrost: '2027-05-19' }

  it('makes one-day tasks with the garden tips', () => {
    const events = fertilizeEvents(settings, { enabled: true, everyWeeks: 8 }, plants('tomato'))
    const tips = `${INTRO} Heavy feeders, give these the most: Tomato.`
    expect(events).toEqual([
      { kind: 'fertilize', start: '2027-05-19', end: '2027-05-19', tips },
      { kind: 'fertilize', start: '2027-07-14', end: '2027-07-14', tips },
    ])
  })

  it('makes none when the setting is off', () => {
    expect(fertilizeEvents(settings, { enabled: false, everyWeeks: 2 }, plants('tomato'))).toEqual([])
  })

  it('makes none for an empty garden', () => {
    expect(fertilizeEvents(settings, { enabled: true, everyWeeks: 2 }, [])).toEqual([])
  })

  it('uses the first fall frost for the stop date', () => {
    const events = fertilizeEvents(
      { lastFrost: '2027-05-19', firstFrost: '2027-07-14' },
      defaultFertilizeSettings(),
      plants('pea'),
    )
    // Stop: 2027-06-02.
    expect(events.map((e) => e.start)).toEqual(['2027-05-19', '2027-06-02'])
  })
})
