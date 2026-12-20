import { describe, expect, it } from 'vitest'
import {
  hasPlanInputs,
  PAGE_NAMES,
  pageFromHash,
  pageHash,
  PAGES,
  pageTitle,
  PLANT_HEALTH_VIEW_NAMES,
  PLANT_HEALTH_VIEWS,
  plantHealthHash,
  plantHealthViewFromHash,
} from './pages'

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

  it('counts a perennial on its own, but not an unknown one', () => {
    const perennial = (...ids: string[]) => ({ ...main(), perennialIds: ids })
    expect(hasPlanInputs(FROST, perennial('perennial-lilac'))).toBe(true)
    expect(hasPlanInputs({}, perennial('perennial-lilac'))).toBe(false)
    expect(hasPlanInputs(FROST, perennial('perennial-kudzu'))).toBe(false)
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

describe('Plant health views', () => {
  it('has Garden then Hydroponics, each with a name', () => {
    expect(PLANT_HEALTH_VIEWS).toEqual(['garden', 'hydroponics'])
    expect(PLANT_HEALTH_VIEWS.map((v) => PLANT_HEALTH_VIEW_NAMES[v])).toEqual(['Garden', 'Hydroponics'])
  })

  it('links Garden to the page hash and Hydroponics to a sub-path', () => {
    expect(plantHealthHash('garden')).toBe('#plant-health')
    expect(plantHealthHash('hydroponics')).toBe('#plant-health/hydroponics')
  })

  it.each([
    ['#plant-health', 'garden'],
    ['#plant-health/hydroponics', 'hydroponics'],
    // Unknown or misspelled sub-paths, and other pages, fall back to Garden.
    ['#plant-health/', 'garden'],
    ['#plant-health/Hydroponics', 'garden'],
    ['#plant-health/hydroponics/', 'garden'],
    ['#plant-health/pests', 'garden'],
    ['#hydroponics', 'garden'],
    ['', 'garden'],
  ] as const)('%j shows the %s view', (hash, view) => {
    expect(plantHealthViewFromHash(hash)).toBe(view)
  })

  it.each(['#plant-health/hydroponics', '#plant-health/', '#plant-health/pests', '#plant-health/hydroponics/'])(
    'treats the sub-path %j as the Plant health page, never the default',
    (hash) => {
      expect(pageFromHash(hash, true)).toBe('plant-health')
      expect(pageFromHash(hash, false)).toBe('plant-health')
    },
  )

  it.each(['#plant-healthy', '#plant-health-hydroponics', '#Plant-health/hydroponics', 'plant-health/hydroponics', '#hydroponics/plant-health'])(
    'does not treat %j as Plant health',
    (hash) => {
      expect(pageFromHash(hash, true)).toBe('plan')
      expect(pageFromHash(hash, false)).toBe('setup')
    },
  )

  it('round-trips each view through the hash', () => {
    for (const view of PLANT_HEALTH_VIEWS) {
      expect(pageFromHash(plantHealthHash(view), false)).toBe('plant-health')
      expect(plantHealthViewFromHash(plantHealthHash(view))).toBe(view)
    }
  })

  it('names the Hydroponics view in the title, not the default Garden view', () => {
    expect(pageTitle('plant-health', 'garden')).toBe('Plant health – Garden planner')
    expect(pageTitle('plant-health')).toBe('Plant health – Garden planner')
    expect(pageTitle('plant-health', 'hydroponics')).toBe('Plant health: Hydroponics – Garden planner')
    // Other pages ignore the view.
    expect(pageTitle('hydroponics', 'hydroponics')).toBe('Hydroponics – Garden planner')
  })
})
