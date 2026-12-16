import { describe, expect, it } from 'vitest'
import { hasPlanInputs, PAGE_NAMES, pageFromHash, pageHash, PAGES, pageTitle } from './pages'

describe('pageFromHash', () => {
  it.each([
    ['#setup', false, 'setup'],
    ['#setup', true, 'setup'],
    ['#plan', false, 'plan'],
    ['#plan', true, 'plan'],
    ['#notes', false, 'notes'],
    ['#notes', true, 'notes'],
    ['#plant-health', false, 'plant-health'],
    ['#plant-health', true, 'plant-health'],
    ['#hydroponics', false, 'hydroponics'],
    ['#hydroponics', true, 'hydroponics'],
  ] as const)('%s (ready: %s) picks %s', (hash, ready, expected) => {
    expect(pageFromHash(hash, ready)).toBe(expected)
  })

  it.each(['', '#', '#unknown', '#Plan', '#plan/', 'plan', '#setup#plan', '#Notes', 'notes', '#note', '#Plant-health', '#plant', '#Hydroponics', '#hydro'])(
    'falls back to the default for %j',
    (hash) => {
      expect(pageFromHash(hash, false)).toBe('setup')
      expect(pageFromHash(hash, true)).toBe('plan')
    },
  )
})

describe('hasPlanInputs', () => {
  const FROST = { lastFrost: '2027-05-05' }
  const main = (...ids: string[]) => ({ selectedPlantIds: ids, fallCropPlantIds: [] })
  const fallCrop = (...ids: string[]) => ({ selectedPlantIds: [], fallCropPlantIds: ids })

  it('needs both a last frost date and a plant', () => {
    expect(hasPlanInputs({}, main())).toBe(false)
    expect(hasPlanInputs(FROST, main())).toBe(false)
    expect(hasPlanInputs({}, main('tomato'))).toBe(false)
    expect(hasPlanInputs(FROST, main('tomato'))).toBe(true)
  })

  it('counts a fall crop on its own as a plant', () => {
    expect(hasPlanInputs(FROST, fallCrop('lettuce'))).toBe(true)
    expect(hasPlanInputs({}, fallCrop('lettuce'))).toBe(false)
    // Tomato has no fall crop, so this opt-in means nothing.
    expect(hasPlanInputs(FROST, fallCrop('tomato'))).toBe(false)
  })

  it('ignores plant ids that are not in the catalog', () => {
    expect(hasPlanInputs(FROST, main('not-a-plant'))).toBe(false)
    expect(hasPlanInputs(FROST, main('not-a-plant', 'tomato'))).toBe(true)
  })
})

describe('pageHash and pageTitle', () => {
  it('round-trips through pageFromHash', () => {
    expect(pageFromHash(pageHash('setup'), true)).toBe('setup')
    expect(pageFromHash(pageHash('plan'), false)).toBe('plan')
    expect(pageFromHash(pageHash('notes'), false)).toBe('notes')
    expect(pageFromHash(pageHash('plant-health'), true)).toBe('plant-health')
    expect(pageHash('notes')).toBe('#notes')
    expect(pageFromHash(pageHash('hydroponics'), false)).toBe('hydroponics')
    expect(pageHash('plant-health')).toBe('#plant-health')
    expect(pageHash('hydroponics')).toBe('#hydroponics')
  })

  it('names the page first, then the app', () => {
    expect(pageTitle('setup')).toBe('Setup – Garden planner')
    expect(pageTitle('plan')).toBe('My plan – Garden planner')
    expect(pageTitle('notes')).toBe('Notes – Garden planner')
    expect(pageTitle('plant-health')).toBe('Plant health – Garden planner')
    expect(pageTitle('hydroponics')).toBe('Hydroponics – Garden planner')
  })
})

describe('PAGES', () => {
  it('lists Notes after My plan, then Plant health, then Hydroponics, each with a name', () => {
    expect(PAGES).toEqual(['setup', 'plan', 'notes', 'plant-health', 'hydroponics'])
    expect(PAGES.map((p) => PAGE_NAMES[p])).toEqual([
      'Setup',
      'My plan',
      'Notes',
      'Plant health',
      'Hydroponics',
    ])
  })
})
