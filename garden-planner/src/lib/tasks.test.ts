import { describe, expect, it } from 'vitest'
import { eventLabel } from './agenda'
import { eventUid } from './ics'
import { careEvents } from './perennialCare'
import { BUILT_IN_CATALOG, chosenPerennials } from './catalog'
import { PLANTS } from './plants'
import { computeGardenSchedule, type ScheduleEvent } from './schedule'
import {
  countDone,
  doneAnnouncement,
  focusTargetAfterHide,
  hiddenDoneText,
  isDone,
  isTaskKey,
  setDone,
  splitByDone,
  summarizeDay,
  summarizeProgress,
  taskKey,
  visibleEvents,
} from './tasks'

const TOMATO_START: ScheduleEvent = {
  plantId: 'tomato',
  kind: 'startIndoors',
  start: '2027-03-24',
  end: '2027-04-07',
}
const TOMATO_TRANSPLANT: ScheduleEvent = {
  plantId: 'tomato',
  kind: 'transplant',
  start: '2027-05-19',
  end: '2027-06-02',
}
const PEA_SOW: ScheduleEvent = { plantId: 'pea', kind: 'directSow', start: '2027-04-07', end: '2027-04-21' }

function tomatoEvents(lastFrost: string): ScheduleEvent[] {
  const tomato = PLANTS.filter((p) => p.id === 'tomato')
  return computeGardenSchedule(tomato, { lastFrost }).events
}

describe('taskKey', () => {
  it('uses the plant, step and the year of the start date', () => {
    expect(taskKey(TOMATO_START)).toBe('tomato-startIndoors-2027')
  })

  it('matches the .ics UID without its domain', () => {
    expect(eventUid(TOMATO_START)).toBe(`${taskKey(TOMATO_START)}@garden-planner`)
  })

  it('stays the same when the frost date moves a few days within the year', () => {
    const before = tomatoEvents('2027-05-05').map(taskKey)
    const after = tomatoEvents('2027-05-09').map(taskKey)
    expect(after).toEqual(before)
    expect(before).toEqual([
      'tomato-startIndoors-2027',
      'tomato-hardenOff-2027',
      'tomato-transplant-2027',
    ])
  })

  it('changes for a start that moves into the previous year', () => {
    // Last frost Feb 1, 2027: starting indoors 8 weeks before is Dec 7, 2026.
    const keys = tomatoEvents('2027-02-01').map(taskKey)
    expect(keys).toContain('tomato-startIndoors-2026')
    expect(keys).toContain('tomato-transplant-2027')
  })

  it('uses the start year even when the window ends in the next year', () => {
    expect(taskKey({ ...TOMATO_START, start: '2026-12-31', end: '2027-01-14' })).toBe(
      'tomato-startIndoors-2026',
    )
  })

  it('handles a leap day start and pads short years', () => {
    expect(taskKey({ ...TOMATO_START, start: '2028-02-29' })).toBe('tomato-startIndoors-2028')
    expect(taskKey({ ...TOMATO_START, start: '0099-03-01' })).toBe('tomato-startIndoors-0099')
  })

  it('gives a fall crop keys and UIDs distinct from the same plant\'s spring steps', () => {
    const broccoli = PLANTS.filter((p) => p.id === 'broccoli')
    const settings = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }
    const events = computeGardenSchedule(broccoli, settings, new Set(['broccoli'])).events
    const keys = events.map(taskKey)
    expect(keys).toEqual([
      'broccoli-startIndoors-2027',
      'broccoli-hardenOff-2027',
      'broccoli-transplant-2027',
      'broccoli-fallStartIndoors-2027',
      'broccoli-fallHardenOff-2027',
      'broccoli-fallTransplant-2027',
    ])
    expect(new Set(events.map(eventUid)).size).toBe(events.length)
  })

  it('differs by plant and step', () => {
    expect(taskKey(TOMATO_TRANSPLANT)).not.toBe(taskKey(TOMATO_START))
    expect(taskKey({ ...TOMATO_START, plantId: 'pepper' })).not.toBe(taskKey(TOMATO_START))
  })
})

describe('isTaskKey', () => {
  it.each([
    'tomato-startIndoors-2027',
    'bush-bean-directSow-2027',
    'garlic-fallPlant-0099',
    'broccoli-fallStartIndoors-2027',
    'broccoli-fallHardenOff-2027',
    'broccoli-fallTransplant-2027',
    'lettuce-fallDirectSow-2027',
    'perennial-lilac-prune-2027',
    'perennial-mexican-feather-grass-cutBack-2027',
    'perennial-iris-divide-0099',
  ])(
    'accepts %j',
    (key) => {
      expect(isTaskKey(key)).toBe(true)
    },
  )

  it.each([
    '',
    'tomato',
    'tomato-startIndoors',
    'tomato-sprout-2027',
    'tomato-startIndoors-27',
    '-startIndoors-2027',
    'perennial-lilac-weed-2027',
    'perennial-lilac-prune-27',
    'perennial--prune-2027',
    'lilac-prune-2027',
    'perennial-lilac-startIndoors-x',
    7,
    null,
    ['tomato-startIndoors-2027'],
  ])('rejects %j', (value) => {
    expect(isTaskKey(value)).toBe(false)
  })
})

describe('setDone', () => {
  it('adds a key once and removes it', () => {
    const once = setDone([], 'tomato-startIndoors-2027', true)
    expect(once).toEqual(['tomato-startIndoors-2027'])
    expect(setDone(once, 'tomato-startIndoors-2027', true)).toEqual(['tomato-startIndoors-2027'])
    expect(setDone(once, 'tomato-startIndoors-2027', false)).toEqual([])
  })

  it('leaves other keys alone and never mutates its input', () => {
    const done = ['a-directSow-2027', 'b-directSow-2027']
    expect(setDone(done, 'a-directSow-2027', false)).toEqual(['b-directSow-2027'])
    expect(setDone(done, 'c-directSow-2027', false)).toEqual(done)
    expect(done).toEqual(['a-directSow-2027', 'b-directSow-2027'])
  })
})

describe('isDone, visibleEvents and countDone', () => {
  const events = [TOMATO_START, PEA_SOW, TOMATO_TRANSPLANT]
  const done = new Set([taskKey(PEA_SOW), 'pepper-startIndoors-2027'])

  it('checks the key', () => {
    expect(isDone(PEA_SOW, done)).toBe(true)
    expect(isDone(TOMATO_START, done)).toBe(false)
    // Same plant and step, another year: a different task.
    expect(isDone({ ...PEA_SOW, start: '2028-04-07', end: '2028-04-21' }, done)).toBe(false)
  })

  it('hides done events, keeping order, unless showCompleted is on', () => {
    expect(visibleEvents(events, done, false)).toEqual([TOMATO_START, TOMATO_TRANSPLANT])
    expect(visibleEvents(events, done, true)).toEqual(events)
    expect(visibleEvents(events, new Set(), false)).toEqual(events)
  })

  it('counts only done keys among the events', () => {
    expect(countDone(events, done)).toBe(1)
    expect(countDone(events, new Set())).toBe(0)
    expect(countDone([], done)).toBe(0)
  })
})

describe('wording', () => {
  it('names the task', () => {
    expect(eventLabel(TOMATO_START, BUILT_IN_CATALOG)).toBe('Tomato: Start seeds indoors')
  })

  it('announces done and not done', () => {
    expect(doneAnnouncement(TOMATO_START, true, BUILT_IN_CATALOG)).toBe(
      'Tomato: Start seeds indoors marked done.',
    )
    expect(doneAnnouncement(PEA_SOW, false, BUILT_IN_CATALOG)).toBe(
      'Pea: Direct sow outdoors marked not done.',
    )
  })

  it('counts hidden tasks, singular and plural', () => {
    expect(hiddenDoneText(1)).toBe('1 done task hidden.')
    expect(hiddenDoneText(3)).toBe('3 done tasks hidden.')
  })
})

describe('focusTargetAfterHide', () => {
  const keys = ['a', 'b', 'c']

  it('picks the next task', () => {
    expect(focusTargetAfterHide(keys, 'a')).toBe('b')
    expect(focusTargetAfterHide(keys, 'b')).toBe('c')
  })

  it('picks the previous task for the last one', () => {
    expect(focusTargetAfterHide(keys, 'c')).toBe('b')
  })

  it('returns undefined for the only task or an unknown key', () => {
    expect(focusTargetAfterHide(['a'], 'a')).toBeUndefined()
    expect(focusTargetAfterHide(keys, 'z')).toBeUndefined()
    expect(focusTargetAfterHide([], 'a')).toBeUndefined()
  })
})

describe('splitByDone', () => {
  it('splits into to do and done, keeping date order in each', () => {
    const events = [TOMATO_START, PEA_SOW, TOMATO_TRANSPLANT]
    const done = new Set([taskKey(TOMATO_START), taskKey(TOMATO_TRANSPLANT)])
    expect(splitByDone(events, done)).toEqual({
      todo: [PEA_SOW],
      done: [TOMATO_START, TOMATO_TRANSPLANT],
    })
    expect(splitByDone(events, new Set())).toEqual({ todo: events, done: [] })
  })
})

describe('summarizeProgress', () => {
  it('says nothing when none are done or there are no dates', () => {
    expect(summarizeProgress(4, 0)).toBeUndefined()
    expect(summarizeProgress(0, 0)).toBeUndefined()
    expect(summarizeProgress(0, 2)).toBeUndefined()
  })

  it('counts done and to do, singular and plural', () => {
    expect(summarizeProgress(4, 1)).toBe('1 task done, 3 to do.')
    expect(summarizeProgress(4, 3)).toBe('3 tasks done, 1 to do.')
  })

  it('says when all are done, singular and plural', () => {
    expect(summarizeProgress(4, 4)).toBe('All 4 tasks are done.')
    expect(summarizeProgress(1, 1)).toBe('Your 1 task is done.')
  })

  it('clamps a done count above the total', () => {
    expect(summarizeProgress(3, 9)).toBe('All 3 tasks are done.')
  })
})

describe('summarizeDay', () => {
  const done = new Set([taskKey(PEA_SOW)])

  it('counts the day’s tasks to do and done', () => {
    expect(summarizeDay('2027-04-07', [TOMATO_START, PEA_SOW], done)).toBe(
      'Tasks for Wed, Apr 7, 2027: 1 to do, 1 done.',
    )
    expect(summarizeDay('2027-04-07', [TOMATO_START], done)).toBe(
      'Tasks for Wed, Apr 7, 2027: 1 to do.',
    )
    expect(summarizeDay('2027-04-07', [PEA_SOW], done)).toBe('Tasks for Wed, Apr 7, 2027: 1 done.')
  })

  it('says none for a day without tasks, including a leap day', () => {
    expect(summarizeDay('2028-02-29', [], done)).toBe('Tasks for Tue, Feb 29, 2028: none.')
  })
})

describe('fertilize tasks', () => {
  const FEED: ScheduleEvent = {
    kind: 'fertilize',
    start: '2027-05-19',
    end: '2027-05-19',
    tips: 'Feed.',
  }
  const NEXT_FEED: ScheduleEvent = { ...FEED, start: '2027-06-02', end: '2027-06-02' }

  it('keys each reminder by its date, so each is its own task', () => {
    expect(taskKey(FEED)).toBe('garden-fertilize-2027-05-19')
    expect(taskKey(NEXT_FEED)).toBe('garden-fertilize-2027-06-02')
    expect(eventUid(FEED)).toBe('garden-fertilize-2027-05-19@garden-planner')
  })

  it('keeps a leap day and a short year in the key', () => {
    expect(taskKey({ ...FEED, start: '2028-02-29', end: '2028-02-29' })).toBe('garden-fertilize-2028-02-29')
    expect(taskKey({ ...FEED, start: '0099-05-01', end: '0099-05-01' })).toBe('garden-fertilize-0099-05-01')
  })

  it('marks one reminder done without touching the others', () => {
    const done = new Set(setDone([], taskKey(FEED), true))
    expect(isDone(FEED, done)).toBe(true)
    expect(isDone(NEXT_FEED, done)).toBe(false)
    expect(splitByDone([FEED, NEXT_FEED, TOMATO_START], done)).toEqual({
      todo: [NEXT_FEED, TOMATO_START],
      done: [FEED],
    })
  })

  it.each(['garden-fertilize-2027-05-19', 'garden-fertilize-2028-02-29'])('accepts the key %j', (key) => {
    expect(isTaskKey(key)).toBe(true)
  })

  it.each([
    'garden-fertilize-2027',
    'garden-fertilize-2027-02-29',
    'garden-fertilize-2027-5-19',
    'garden-fertilize-',
    'tomato-fertilize-2027',
    'garden-fertilize-2027-05-19x',
  ])('rejects the key %j', (key) => {
    expect(isTaskKey(key)).toBe(false)
  })

  it('is labelled and announced without a plant name', () => {
    expect(eventLabel(FEED, BUILT_IN_CATALOG)).toBe('Fertilize garden')
    expect(doneAnnouncement(FEED, true, BUILT_IN_CATALOG)).toBe('Fertilize garden marked done.')
    expect(doneAnnouncement(FEED, false, BUILT_IN_CATALOG)).toBe(
      'Fertilize garden marked not done.',
    )
  })

  it('counts in the day summary like any task', () => {
    const done = new Set([taskKey(FEED)])
    expect(summarizeDay('2027-05-19', [FEED, TOMATO_START], done)).toBe(
      'Tasks for Wed, May 19, 2027: 1 to do, 1 done.',
    )
  })
})

describe('perennial care tasks', () => {
  const both = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }
  const iris = (settings: { lastFrost: string; firstFrost?: string }) =>
    careEvents(chosenPerennials(BUILT_IN_CATALOG, ['perennial-iris']), settings).events

  it('keys each task by perennial, action and start year, unique per task', () => {
    const keys = iris(both).map(taskKey)
    expect(keys).toEqual([
      'perennial-iris-deadhead-2027',
      'perennial-iris-divide-2027',
      'perennial-iris-cutBack-2027',
    ])
    expect(keys.every(isTaskKey)).toBe(true)
    expect(iris(both).map(eventUid)).toEqual(keys.map((k) => `${k}@garden-planner`))
  })

  it('gives each year its own task, and keeps a task done when the frost date moves a little', () => {
    const next = iris({ lastFrost: '2028-05-03', firstFrost: '2028-10-05' }).map(taskKey)
    expect(next).toEqual([
      'perennial-iris-deadhead-2028',
      'perennial-iris-divide-2028',
      'perennial-iris-cutBack-2028',
    ])
    const done = new Set(['perennial-iris-divide-2027'])
    const moved = iris({ lastFrost: '2027-05-09', firstFrost: '2027-10-10' })
    expect(moved.filter((e) => isDone(e, done)).map((e) => e.action)).toEqual(['divide'])
    expect(countDone(iris({ lastFrost: '2028-05-03', firstFrost: '2028-10-05' }), done)).toBe(0)
  })

  it('uses the start year for a window that crosses into the next year', () => {
    const [cutBack] = iris({ lastFrost: '2027-05-05', firstFrost: '2027-12-27' }).filter(
      (e) => e.action === 'cutBack',
    )
    expect(cutBack).toMatchObject({ start: '2027-12-27', end: '2028-01-17' })
    expect(taskKey(cutBack)).toBe('perennial-iris-cutBack-2027')
  })

  it('names the task and announces done marks', () => {
    const [deadhead] = iris(both)
    expect(eventLabel(deadhead, BUILT_IN_CATALOG)).toBe('Iris (bearded): Deadhead')
    expect(doneAnnouncement(deadhead, true, BUILT_IN_CATALOG)).toBe(
      'Iris (bearded): Deadhead marked done.',
    )
  })
})
