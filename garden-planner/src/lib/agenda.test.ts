import { describe, expect, it } from 'vitest'
import {
  buildAgenda,
  eventLabel,
  eventStep,
  eventSubject,
  eventTips,
  groupEventsByMonth,
  perennialName,
  plantName,
  plantTips,
  summarizeAgenda,
} from './agenda'
import { BUILT_IN_CATALOG } from './catalog'
import type { FertilizeSettings } from './fertilize'
import type { PlantEvent, ScheduleEvent } from './schedule'

/** Fertilizing reminders off, for tests about the plant steps only. */
const OFF: FertilizeSettings = { enabled: false, everyWeeks: 2 }

function allEvents(agenda: ReturnType<typeof buildAgenda>): ScheduleEvent[] {
  if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
  return agenda.groups.flatMap((g) => g.events)
}

function plantEvents(agenda: ReturnType<typeof buildAgenda>): PlantEvent[] {
  return allEvents(agenda).filter(
    (e): e is PlantEvent => e.kind !== 'fertilize' && e.kind !== 'perennialCare',
  )
}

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
    expect(buildAgenda({}, { selectedPlantIds: ['tomato'] })).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: false,
    })
  })

  it('reports missing plants', () => {
    expect(buildAgenda(settings, { selectedPlantIds: [] })).toEqual({
      status: 'incomplete',
      missingLastFrost: false,
      missingPlants: true,
    })
  })

  it('treats unknown plant ids as nothing selected', () => {
    expect(buildAgenda(settings, { selectedPlantIds: ['kudzu'] })).toMatchObject({
      missingPlants: true,
    })
  })

  it('reports both missing', () => {
    expect(buildAgenda({}, { selectedPlantIds: [] })).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: true,
    })
  })

  it('builds tomato events from the entered last frost', () => {
    const agenda = buildAgenda(settings, { selectedPlantIds: ['tomato'], fertilize: OFF })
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
    const agenda = buildAgenda(settings, { selectedPlantIds: ['tomato', 'basil'], fertilize: OFF })
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(plantEvents(agenda).slice(0, 2).map((e) => e.plantId)).toEqual(['basil', 'tomato'])
  })

  it('passes schedule warnings through', () => {
    const agenda = buildAgenda(settings, { selectedPlantIds: ['garlic'], fertilize: OFF })
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    expect(agenda.groups).toEqual([])
    expect(agenda.warnings).toEqual([
      'Garlic: fall planting skipped because no first fall frost date is set.',
    ])
  })

  it('adds fall crops for the plants that opted in, selected for spring or not', () => {
    const agenda = buildAgenda({ ...settings, firstFrost: '2027-10-07' }, {
      selectedPlantIds: ['lettuce', 'pea'],
      fallCropPlantIds: ['lettuce', 'spinach'],
    })
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    const fall = plantEvents(agenda).filter((e) => e.kind.startsWith('fall'))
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
      return plantEvents(agenda).map((e) => `${e.plantId}/${e.kind}`)
    }

    it('spring only: just the spring steps', () => {
      expect(kinds(buildAgenda(both, {
        selectedPlantIds: ['spinach'],
      }))).toEqual(['spinach/directSow'])
    })

    it('fall only: just the fall crop, no spring steps', () => {
      const agenda = buildAgenda(both, { selectedPlantIds: [], fallCropPlantIds: ['spinach'] })
      expect(kinds(agenda)).toEqual(['spinach/fallDirectSow'])
      expect(agenda).toMatchObject({ plantCount: 1 })
    })

    it('both: spring steps and the fall crop, counted as one plant', () => {
      const agenda = buildAgenda(both, {
        selectedPlantIds: ['broccoli'],
        fallCropPlantIds: ['broccoli'],
      })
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
      expect(kinds(buildAgenda(both, {
        selectedPlantIds: ['garlic'],
      }))).toEqual(['garlic/fallPlant'])
      // A fall crop opt-in means nothing for garlic (storage drops it on load, too).
      expect(buildAgenda(both, {
        selectedPlantIds: [],
        fallCropPlantIds: ['garlic'],
      })).toMatchObject({
        status: 'incomplete',
        missingPlants: true,
      })
    })

    it('a fall crop alone with no first fall frost: ready, with a warning and no dates', () => {
      const agenda = buildAgenda(settings, { selectedPlantIds: [], fallCropPlantIds: ['lettuce'] })
      expect(kinds(agenda)).toEqual([])
      expect(agenda).toMatchObject({
        warnings: ['Lettuce: fall crop skipped because no first fall frost date is set.'],
      })
    })
  })

  it('warns instead of adding fall crops without a first fall frost', () => {
    const agenda = buildAgenda(settings, {
      selectedPlantIds: ['lettuce'],
      fallCropPlantIds: ['lettuce'],
    })
    if (agenda.status !== 'ready') throw new Error(`unexpected ${agenda.status}`)
    const events = agenda.groups.flatMap((g) => g.events)
    expect(events.some((e) => e.kind.startsWith('fall'))).toBe(false)
    expect(agenda.warnings).toEqual([
      'Lettuce: fall crop skipped because no first fall frost date is set.',
    ])
  })

  it('returns an error instead of throwing when dates fall out of range', () => {
    const agenda = buildAgenda({ lastFrost: '0000-01-05' }, { selectedPlantIds: ['tomato'] })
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
    expect(summarizeAgenda(buildAgenda({}, { selectedPlantIds: [] }))).toBe(
      'Enter your last spring frost date and pick at least one plant or perennial to see your schedule.',
    )
    expect(summarizeAgenda(buildAgenda({}, { selectedPlantIds: ['tomato'] }))).toBe(
      'Enter your last spring frost date to see your schedule.',
    )
    expect(summarizeAgenda(buildAgenda(settings, { selectedPlantIds: [] }))).toBe(
      'Pick at least one plant or perennial to see your schedule.',
    )
  })

  it('reports an error', () => {
    expect(summarizeAgenda({ status: 'error', message: 'boom' })).toContain('boom')
  })

  it('counts dates and plants', () => {
    // Tomato: start indoors, harden off, transplant. Pea: direct sow.
    expect(summarizeAgenda(buildAgenda(settings, {
      selectedPlantIds: ['tomato', 'pea'],
      fertilize: OFF,
    }))).toBe(
      '4 planting dates for 2 plants.',
    )
  })

  it('uses singular forms', () => {
    expect(summarizeAgenda(buildAgenda(settings, {
      selectedPlantIds: ['pea'],
      fertilize: OFF,
    }))).toBe(
      '1 planting date for 1 plant.',
    )
  })

  it('handles a plant with no dates', () => {
    expect(summarizeAgenda(buildAgenda(settings, {
      selectedPlantIds: ['garlic'],
      fertilize: OFF,
    }))).toBe(
      'No planting dates for 1 plant.',
    )
  })

  it('adds the fertilizing reminders after the planting dates', () => {
    // 2027-05-05 to Aug 31 every 2 weeks: May 5, 19, Jun 2, 16, 30, Jul 14, 28, Aug 11, 25.
    expect(summarizeAgenda(buildAgenda(settings, { selectedPlantIds: ['tomato', 'pea'] }))).toBe(
      '4 planting dates for 2 plants. Plus 9 fertilizing reminders.',
    )
    expect(summarizeAgenda(buildAgenda(settings, { selectedPlantIds: ['garlic'] }))).toBe(
      'No planting dates for 1 plant. Plus 9 fertilizing reminders.',
    )
  })

  it('uses the singular for one fertilizing reminder', () => {
    expect(
      summarizeAgenda(
        buildAgenda({ lastFrost: '2027-05-05', firstFrost: '2027-06-16' }, {
          selectedPlantIds: ['pea'],
        }),
      ),
    ).toBe('1 planting date for 1 plant. Plus 1 fertilizing reminder.')
  })
})

describe('buildAgenda fertilizing reminders', () => {
  const settings = { lastFrost: '2027-05-05' }

  it('adds them by default, mixed into the plant steps by date', () => {
    const events = allEvents(buildAgenda(settings, { selectedPlantIds: ['tomato'] }))
    const fertilize = events.filter((e) => e.kind === 'fertilize')
    expect(fertilize.map((e) => e.start)).toEqual([
      '2027-05-05',
      '2027-05-19',
      '2027-06-02',
      '2027-06-16',
      '2027-06-30',
      '2027-07-14',
      '2027-07-28',
      '2027-08-11',
      '2027-08-25',
    ])
    const starts = events.map((e) => e.start)
    expect(starts).toEqual([...starts].sort())
  })

  it('puts a fertilize task after plant steps that start the same day', () => {
    // Tomato transplant opens 1 week after last frost; fertilize with a 1-week interval too.
    const events = allEvents(buildAgenda(settings, {
      selectedPlantIds: ['tomato'],
      fertilize: { enabled: true, everyWeeks: 1 },
    }))
    const sameDay = events.filter((e) => e.start === '2027-05-12').map((e) => e.kind)
    expect(sameDay).toEqual(['transplant', 'fertilize'])
  })

  it('uses the interval and gives each task the garden tips', () => {
    const events = allEvents(
      buildAgenda(settings, {
        selectedPlantIds: ['tomato', 'carrot'],
        fertilize: { enabled: true, everyWeeks: 8 },
      }),
    ).filter((e) => e.kind === 'fertilize')
    expect(events).toEqual([
      {
        kind: 'fertilize',
        start: '2027-05-05',
        end: '2027-05-05',
        tips: 'Mix liquid feed at half strength unless the label says otherwise. Heavy feeders, give these the most: Tomato. Go light or skip: Carrot.',
      },
      {
        kind: 'fertilize',
        start: '2027-06-30',
        end: '2027-06-30',
        tips: 'Mix liquid feed at half strength unless the label says otherwise. Heavy feeders, give these the most: Tomato. Go light or skip: Carrot.',
      },
      {
        kind: 'fertilize',
        start: '2027-08-25',
        end: '2027-08-25',
        tips: 'Mix liquid feed at half strength unless the label says otherwise. Heavy feeders, give these the most: Tomato. Go light or skip: Carrot.',
      },
    ])
  })

  it('adds none when the setting is off', () => {
    expect(allEvents(buildAgenda(settings, {
      selectedPlantIds: ['tomato'],
      fertilize: OFF,
    })).some((e) => e.kind === 'fertilize')).toBe(false)
  })

  it('counts a fall-crop-only garden as having plants', () => {
    const agenda = buildAgenda({ ...settings, firstFrost: '2027-10-07' }, {
      selectedPlantIds: [],
      fallCropPlantIds: ['spinach'],
    })
    // Stop 6 weeks before 2027-10-07 = 2027-08-26; the last reminder is Aug 25.
    const fertilize = allEvents(agenda).filter((e) => e.kind === 'fertilize')
    expect(fertilize.at(-1)?.start).toBe('2027-08-25')
  })
})

describe('eventTips', () => {
  it('gives a plant step its plant tips', () => {
    const step = (plantId: string): ScheduleEvent => ({
      plantId,
      kind: 'startIndoors',
      start: '2027-03-01',
      end: '2027-03-08',
    })
    expect(eventTips(step('basil'), BUILT_IN_CATALOG)).toBe('Very frost-tender.')
    expect(eventTips(step('tomato'), BUILT_IN_CATALOG)).toBeUndefined()
  })

  it('gives a fertilize task its own tips', () => {
    const feed: ScheduleEvent = {
      kind: 'fertilize',
      start: '2027-05-05',
      end: '2027-05-05',
      tips: 'Feed.',
    }
    expect(eventTips(feed, BUILT_IN_CATALOG)).toBe('Feed.')
  })
})

describe('perennial care in the agenda', () => {
  const both = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }
  const label = (e: ScheduleEvent) => eventLabel(e, BUILT_IN_CATALOG)

  it('mixes care tasks with planting steps and fertilizing by date', () => {
    const agenda = buildAgenda(both, {
      selectedPlantIds: ['tomato'],
      fertilize: { enabled: true, everyWeeks: 4 },
      perennialIds: ['perennial-lilac'],
    })
    if (agenda.status !== 'ready') throw new Error(agenda.status)
    expect(agenda.plantCount).toBe(1)
    expect(agenda.perennialCount).toBe(1)
    const events = allEvents(agenda)
    const lilac = events.find((e) => e.kind === 'perennialCare')
    expect(lilac).toEqual({
      kind: 'perennialCare',
      perennialId: 'perennial-lilac',
      action: 'prune',
      title: 'Prune',
      detail: 'Right after flowering.',
      start: '2027-05-26',
      end: '2027-06-16',
    })
    // In date order with the rest; the lilac task is in May's group.
    const starts = events.map((e) => e.start)
    expect(starts).toEqual([...starts].sort())
    expect(agenda.groups.find((g) => g.key === '2027-05')?.events).toContain(lilac)
    // Fertilizing stays vegetable-only: its tips don't name perennials.
    const fertilize = events.find((e) => e.kind === 'fertilize')
    expect(fertilize && eventTips(fertilize, BUILT_IN_CATALOG)).not.toMatch(/Lilac/)
  })

  it('is ready with perennials alone, and has no fertilizing reminders then', () => {
    const agenda = buildAgenda(both, { selectedPlantIds: [], perennialIds: ['perennial-iris'] })
    expect(agenda).toMatchObject({ status: 'ready', plantCount: 0, perennialCount: 1 })
    expect(allEvents(agenda).map(label)).toEqual([
      'Iris (bearded): Deadhead',
      // Not needed every year: the condition stays in the title.
      'Iris (bearded): Divide (only if crowded, every 3–5 years)',
      'Iris (bearded): Cut back',
    ])
    expect(summarizeAgenda(agenda)).toBe('3 perennial care tasks for 1 perennial.')
  })

  it('is incomplete without a last frost, or with nothing chosen at all', () => {
    expect(buildAgenda({}, { selectedPlantIds: [], perennialIds: ['perennial-iris'] })).toEqual({
      status: 'incomplete',
      missingLastFrost: true,
      missingPlants: false,
    })
    expect(buildAgenda(both, {
      selectedPlantIds: [],
      perennialIds: ['perennial-kudzu'],
    })).toMatchObject({
      status: 'incomplete',
      missingPlants: true,
    })
  })

  it('skips fall care without a first frost, with a warning', () => {
    const agenda = buildAgenda({ lastFrost: '2027-05-05' }, {
      selectedPlantIds: ['garlic'],
      fertilize: OFF,
      perennialIds: ['perennial-iris'],
    })
    if (agenda.status !== 'ready') throw new Error(agenda.status)
    expect(agenda.warnings).toEqual([
      'Garlic: fall planting skipped because no first fall frost date is set.',
      'Fall care for Iris (bearded) skipped because no first fall frost date is set.',
    ])
    expect(allEvents(agenda).map((e) => e.kind)).toEqual(['perennialCare'])
    expect(summarizeAgenda(agenda)).toBe(
      'No planting dates for 1 plant. 1 perennial care task for 1 perennial.',
    )
  })

  it('summarizes plants, perennials and fertilizing together', () => {
    const agenda = buildAgenda(both, {
      selectedPlantIds: ['tomato'],
      fertilize: { enabled: true, everyWeeks: 4 },
      perennialIds: ['perennial-lilac', 'perennial-apple-tree'],
    })
    expect(summarizeAgenda(agenda)).toMatch(
      /^3 planting dates for 1 plant\. 3 perennial care tasks for 2 perennials\. Plus \d+ fertilizing reminders\.$/,
    )
    const none = buildAgenda({ lastFrost: '2027-05-05' }, {
      selectedPlantIds: [],
      fertilize: OFF,
      perennialIds: ['perennial-apple-tree'],
    })
    expect(summarizeAgenda(none)).toBe('1 perennial care task for 1 perennial.')
  })

  it('names, describes and tags care tasks', () => {
    const [care] = allEvents(buildAgenda(both, {
      selectedPlantIds: [],
      fertilize: OFF,
      perennialIds: ['perennial-lilac'],
    }))
    expect(eventSubject(care, BUILT_IN_CATALOG)).toBe('Lilac')
    expect(eventStep(care)).toBe('Prune')
    expect(eventLabel(care, BUILT_IN_CATALOG)).toBe('Lilac: Prune')
    // The detail the short title leaves out comes first in the tips, then the notes.
    expect(eventTips(care, BUILT_IN_CATALOG)).toMatch(
      /^Right after flowering\. Blooms on last year’s wood/,
    )
    expect(perennialName('perennial-lilac', BUILT_IN_CATALOG)).toBe('Lilac')
    expect(perennialName('perennial-gone', BUILT_IN_CATALOG)).toBe('perennial-gone')
  })

  it('labels plant steps and fertilizing as before', () => {
    const tomato: ScheduleEvent = { plantId: 'tomato', kind: 'startIndoors', start: '2027-03-10', end: '2027-03-24' }
    expect(eventLabel(tomato, BUILT_IN_CATALOG)).toBe('Tomato: Start seeds indoors')
    const feed: ScheduleEvent = {
      kind: 'fertilize',
      start: '2027-05-05',
      end: '2027-05-05',
      tips: 'x',
    }
    expect(eventSubject(feed, BUILT_IN_CATALOG)).toBeUndefined()
    expect(eventLabel(feed, BUILT_IN_CATALOG)).toBe('Fertilize garden')
  })
})
