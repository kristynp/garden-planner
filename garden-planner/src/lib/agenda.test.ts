import { describe, expect, it } from 'vitest'
import {
  buildAgenda,
  groupEventsByMonth,
  plantName,
  plantTips,
  summarizeAgenda,
} from './agenda'
import type { ScheduleEvent } from './schedule'

function event(start: string, end = start, plantId = 'tomato'): ScheduleEvent {
  return { plantId, kind: 'startIndoors', start, end }
}

describe('groupEventsByMonth', () => {
  it('returns no groups for no events', () => {
    expect(groupEventsByMonth([])).toEqual([])
  })

  it('groups by start month and keeps order', () => {
    const a = event('2027-03-24', '2027-04-07')
    const b = event('2027-03-31')
    const c = event('2027-04-01')
    const groups = groupEventsByMonth([a, b, c])
    expect(groups).toEqual([
      { key: '2027-03', label: 'March 2027', events: [a, b] },
      { key: '2027-04', label: 'April 2027', events: [c] },
    ])
  })

  it('separates the same month in different years', () => {
    const groups = groupEventsByMonth([event('2026-12-31'), event('2027-01-01'), event('2027-12-01')])
    expect(groups.map((g) => g.label)).toEqual(['December 2026', 'January 2027', 'December 2027'])
  })

  it('puts a leap day in February', () => {
    const groups = groupEventsByMonth([event('2028-02-29'), event('2028-03-01')])
    expect(groups.map((g) => g.key)).toEqual(['2028-02', '2028-03'])
  })
})

describe('buildAgenda', () => {
  const settings = { lastFrost: '2027-05-05' }

  it('reports a missing last frost', () => {
    expect(buildAgenda({}, ['tomato'])).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: false,
    })
  })

  it('reports missing plants', () => {
    expect(buildAgenda(settings, [])).toEqual({
      status: 'incomplete',
      missingLastFrost: false,
      missingPlants: true,
    })
  })

  it('treats unknown plant ids as nothing selected', () => {
    expect(buildAgenda(settings, ['kudzu'])).toMatchObject({ missingPlants: true })
  })

  it('reports both missing', () => {
    expect(buildAgenda({}, [])).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: true,
    })
  })

  it('builds tomato events from the entered last frost', () => {
    const agenda = buildAgenda(settings, ['tomato'])
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.warnings).toEqual([])
    expect(agenda.groups.map((g) => g.label)).toEqual(['March 2027', 'May 2027'])
    expect(agenda.groups[0].events[0]).toEqual({
      plantId: 'tomato',
      kind: 'startIndoors',
      start: '2027-03-10',
      end: '2027-03-24',
    })
  })

  it('lists plants that share dates in catalog (alphabetical) order, not selection order', () => {
    const agenda = buildAgenda(settings, ['tomato', 'basil'])
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.groups[0].events.map((e) => e.plantId)).toEqual(['basil', 'tomato'])
  })

  it('passes schedule warnings through', () => {
    const agenda = buildAgenda(settings, ['garlic'])
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.groups).toEqual([])
    expect(agenda.warnings).toEqual([
      'Garlic: fall planting skipped because no first fall frost date is set.',
    ])
  })

  it('adds fall crops for the plants that opted in, selected for spring or not', () => {
    const agenda = buildAgenda({ ...settings, firstFrost: '2027-10-07' }, ['lettuce', 'pea'], [
      'lettuce',
      'spinach',
    ])
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    const fall = agenda.groups.flatMap((g) => g.events).filter((e) => e.kind.startsWith('fall'))
    // 8 to 6 weeks (lettuce) and 6 to 4 weeks (spinach) before 2027-10-07; pea didn't opt in.
    expect(fall).toEqual([
      { plantId: 'lettuce', kind: 'fallDirectSow', start: '2027-08-12', end: '2027-08-26' },
      { plantId: 'spinach', kind: 'fallDirectSow', start: '2027-08-26', end: '2027-09-09' },
    ])
    expect(agenda.plantCount).toBe(3)
  })

  describe('spring and fall choices', () => {
    const both = { ...settings, firstFrost: '2027-10-07' }
    function kinds(agenda: ReturnType<typeof buildAgenda>): string[] {
      if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
      return agenda.groups.flatMap((g) => g.events).map((e) => `${e.plantId}/${e.kind}`)
    }

    it('spring only: just the spring steps', () => {
      expect(kinds(buildAgenda(both, ['spinach'], []))).toEqual(['spinach/directSow'])
    })

    it('fall only: just the fall crop, no spring steps', () => {
      const agenda = buildAgenda(both, [], ['spinach'])
      expect(kinds(agenda)).toEqual(['spinach/fallDirectSow'])
      expect(agenda).toMatchObject({ plantCount: 1 })
    })

    it('both: spring steps and the fall crop, counted as one plant', () => {
      const agenda = buildAgenda(both, ['broccoli'], ['broccoli'])
      expect(kinds(agenda)).toEqual([
        'broccoli/startIndoors',
        'broccoli/hardenOff',
        'broccoli/transplant',
        'broccoli/fallStartIndoors',
        'broccoli/fallHardenOff',
        'broccoli/fallTransplant',
      ])
      expect(agenda).toMatchObject({ plantCount: 1 })
    })

    it('fall-only plants: their fall planting comes from the main selection', () => {
      expect(kinds(buildAgenda(both, ['garlic'], []))).toEqual(['garlic/fallPlant'])
      // A fall crop opt-in means nothing for garlic (storage drops it on load, too).
      expect(buildAgenda(both, [], ['garlic'])).toMatchObject({
        status: 'incomplete',
        missingPlants: true,
      })
    })

    it('a fall crop alone with no first fall frost: ready, with a warning and no dates', () => {
      const agenda = buildAgenda(settings, [], ['lettuce'])
      expect(kinds(agenda)).toEqual([])
      expect(agenda).toMatchObject({
        warnings: ['Lettuce: fall crop skipped because no first fall frost date is set.'],
      })
    })
  })

  it('warns instead of adding fall crops without a first fall frost', () => {
    const agenda = buildAgenda(settings, ['lettuce'], ['lettuce'])
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    const events = agenda.groups.flatMap((g) => g.events)
    expect(events.some((e) => e.kind.startsWith('fall'))).toBe(false)
    expect(agenda.warnings).toEqual([
      'Lettuce: fall crop skipped because no first fall frost date is set.',
    ])
  })

  it('returns an error instead of throwing when dates fall out of range', () => {
    const agenda = buildAgenda({ lastFrost: '0000-01-05' }, ['tomato'])
    expect(agenda.status).toBe('error')
  })
})

describe('plantName', () => {
  it('looks up the catalog name', () => {
    expect(plantName('tomato')).toBe('Tomato')
  })

  it('falls back to the id', () => {
    expect(plantName('kudzu')).toBe('kudzu')
  })
})

describe('plantTips', () => {
  it('returns the catalog notes for a plant that has them', () => {
    expect(plantTips('basil')).toBe('Very frost-tender.')
  })

  it('returns undefined for a plant without notes', () => {
    expect(plantTips('tomato')).toBeUndefined()
  })

  it('returns undefined for an unknown plant', () => {
    expect(plantTips('kudzu')).toBeUndefined()
  })
})

describe('summarizeAgenda', () => {
  const settings = { lastFrost: '2027-05-05' }

  it('says what is missing', () => {
    expect(summarizeAgenda(buildAgenda({}, []))).toBe(
      'Enter your last spring frost date and pick at least one plant to see your planting schedule.',
    )
    expect(summarizeAgenda(buildAgenda({}, ['tomato']))).toBe(
      'Enter your last spring frost date to see your planting schedule.',
    )
    expect(summarizeAgenda(buildAgenda(settings, []))).toBe(
      'Pick at least one plant to see your planting schedule.',
    )
  })

  it('reports an error', () => {
    expect(summarizeAgenda({ status: 'error', message: 'boom' })).toContain('boom')
  })

  it('counts dates and plants', () => {
    // Tomato: start indoors, harden off, transplant. Pea: direct sow.
    expect(summarizeAgenda(buildAgenda(settings, ['tomato', 'pea']))).toBe(
      '4 planting dates for 2 plants.',
    )
  })

  it('uses singular forms', () => {
    expect(summarizeAgenda(buildAgenda(settings, ['pea']))).toBe(
      '1 planting date for 1 plant.',
    )
  })

  it('handles a plant with no dates', () => {
    expect(summarizeAgenda(buildAgenda(settings, ['garlic']))).toBe(
      'No planting dates for 1 plant.',
    )
  })
})
