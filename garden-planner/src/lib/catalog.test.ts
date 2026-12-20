import { describe, expect, it } from 'vitest'
import { buildAgenda, eventLabel, eventTips, plantName, plantTips } from './agenda'
import { BUILT_IN_CATALOG, buildCatalog, findPlant, isCustomPlant } from './catalog'
import { buildIcs } from './ics'
import { plantsForYear } from './notes'
import { hasPlanInputs } from './pages'
import { gardenPlantIds, selectAllMain } from './plantSelection'
import { PLANTS, type Plant } from './plants'
import { problemsForPlants, PROBLEMS } from './problems'
import type { PlantEvent } from './schedule'
import { defaultState, loadState, saveState, sanitizeState, STORAGE_KEY, type StorageLike } from './storage'
import { doneAnnouncement, taskKey } from './tasks'

const TOMATILLO: Plant = {
  id: 'custom-tomatillo',
  name: 'Tomatillo',
  feeding: 'heavy',
  startIndoors: { from: -8, to: -6 },
  transplant: { from: 1, to: 2 },
  notes: 'Needs two plants to fruit.',
}
const AMARANTH: Plant = { id: 'custom-amaranth', name: 'amaranth', feeding: 'light', directSow: { from: 1, to: 3 } }
const CROCUS: Plant = { id: 'custom-crocus', name: 'Crocus', feeding: 'light', fallPlant: { from: -4, to: 0 } }

const CATALOG = buildCatalog([TOMATILLO, AMARANTH, CROCUS])

describe('buildCatalog', () => {
  it('is the built-in list, in its order, with no custom plants', () => {
    expect(BUILT_IN_CATALOG.plants).toEqual(PLANTS)
    expect(BUILT_IN_CATALOG.customIds.size).toBe(0)
  })

  it('adds custom plants among the built-ins, alphabetical ignoring case', () => {
    const names = CATALOG.plants.map((p) => p.name)
    expect(names.length).toBe(PLANTS.length + 3)
    expect(names.slice(0, 2)).toEqual(['amaranth', 'Basil'])
    expect(names.indexOf('Crocus')).toBe(names.indexOf('Cucumber') - 1)
    expect(names.indexOf('Tomatillo')).toBe(names.indexOf('Tomato') - 1)
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    expect(names).toEqual(sorted)
  })

  it('looks plants up by id and knows which are custom', () => {
    expect(findPlant(CATALOG, 'custom-tomatillo')).toBe(TOMATILLO)
    expect(findPlant(CATALOG, 'tomato')?.name).toBe('Tomato')
    expect(findPlant(CATALOG, 'nope')).toBeUndefined()
    expect(isCustomPlant(CATALOG, 'custom-tomatillo')).toBe(true)
    expect(isCustomPlant(CATALOG, 'tomato')).toBe(false)
  })

  it('never lets a custom plant replace a built-in one', () => {
    const catalog = buildCatalog([{ ...AMARANTH, id: 'tomato', name: 'Fake' }])
    expect(findPlant(catalog, 'tomato')?.name).toBe('Tomato')
    expect(catalog.plants).toEqual(PLANTS)
  })
})

describe('custom plants in the garden', () => {
  const selection = { selectedPlantIds: ['custom-tomatillo', 'custom-crocus', 'tomato'], fallCropPlantIds: [] }

  it('count as garden plants and plan inputs, and Select all ticks them', () => {
    expect(gardenPlantIds(selection, CATALOG)).toEqual(['custom-crocus', 'custom-tomatillo', 'tomato'])
    // Without the catalog they're unknown, like a plant that was deleted.
    expect(gardenPlantIds(selection)).toEqual(['tomato'])
    expect(hasPlanInputs({ lastFrost: '2027-05-05' }, { selectedPlantIds: ['custom-crocus'], fallCropPlantIds: [] }, CATALOG)).toBe(true)
    expect(selectAllMain(selection, CATALOG).selectedPlantIds).toContain('custom-amaranth')
  })

  it('get schedule steps from the frost dates as entered, across a year boundary', () => {
    const agenda = buildAgenda({ lastFrost: '2027-01-05', firstFrost: '2027-10-07' }, {
      selectedPlantIds: selection.selectedPlantIds,
      fertilize: { enabled: false, everyWeeks: 2 },
      catalog: CATALOG,
    })
    if (agenda.status !== 'ready') throw new Error(`expected a schedule, got ${agenda.status}`)
    const events = agenda.groups.flatMap((g) => g.events)
    const tomatillo = events.filter((e) => 'plantId' in e && e.plantId === 'custom-tomatillo')
    expect(tomatillo).toEqual([
      // 8 to 6 weeks before Jan 5: back into the previous year.
      { plantId: 'custom-tomatillo', kind: 'startIndoors', start: '2026-11-10', end: '2026-11-24' },
      // 10 days of hardening off, ending the day before the transplant window opens.
      { plantId: 'custom-tomatillo', kind: 'hardenOff', start: '2027-01-02', end: '2027-01-11' },
      { plantId: 'custom-tomatillo', kind: 'transplant', start: '2027-01-12', end: '2027-01-19' },
    ])
    const crocus = events.filter((e) => 'plantId' in e && e.plantId === 'custom-crocus')
    expect(crocus).toEqual([
      { plantId: 'custom-crocus', kind: 'fallPlant', start: '2027-09-09', end: '2027-10-07' },
    ])
    expect(agenda.plantCount).toBe(3)
  })

  it('crosses a leap day like any plant', () => {
    const agenda = buildAgenda({ lastFrost: '2028-03-07' }, {
      selectedPlantIds: ['custom-amaranth'],
      catalog: CATALOG,
    })
    if (agenda.status !== 'ready') throw new Error('expected a schedule')
    const sow = agenda.groups.flatMap((g) => g.events).find((e) => e.kind === 'directSow')
    expect(sow).toMatchObject({ start: '2028-03-14', end: '2028-03-28' })
  })

  it('feed into the fertilizing tips by their feeding level', () => {
    const agenda = buildAgenda({ lastFrost: '2027-05-05' }, {
      selectedPlantIds: ['custom-tomatillo'],
      catalog: CATALOG,
    })
    if (agenda.status !== 'ready') throw new Error('expected a schedule')
    const feed = agenda.groups.flatMap((g) => g.events).find((e) => e.kind === 'fertilize')
    expect(feed && eventTips(feed, BUILT_IN_CATALOG)).toContain('Tomatillo')
  })

  it('are named, with tips, in task labels and announcements', () => {
    const event: PlantEvent = { plantId: 'custom-tomatillo', kind: 'transplant', start: '2027-05-12', end: '2027-05-19' }
    expect(plantName('custom-tomatillo', CATALOG)).toBe('Tomatillo')
    expect(plantTips('custom-tomatillo', CATALOG)).toBe('Needs two plants to fruit.')
    expect(plantTips('custom-amaranth', CATALOG)).toBeUndefined()
    expect(eventTips(event, CATALOG)).toBe('Needs two plants to fruit.')
    expect(eventLabel(event, CATALOG)).toBe('Tomatillo: Transplant outdoors')
    expect(doneAnnouncement(event, true, CATALOG)).toBe('Tomatillo: Transplant outdoors marked done.')
    expect(taskKey(event)).toBe('custom-tomatillo-transplant-2027')
  })

  it('export to the calendar file with their name and notes', () => {
    const event: PlantEvent = { plantId: 'custom-tomatillo', kind: 'transplant', start: '2027-05-12', end: '2027-05-19' }
    const ics = buildIcs([event], CATALOG, { now: new Date(Date.UTC(2026, 11, 19)) }).replace(/\r\n /g, '')
    expect(ics).toContain('SUMMARY:Tomatillo: Transplant outdoors')
    expect(ics).toContain('UID:custom-tomatillo-transplant-2027@')
    expect(ics).toContain('Needs two plants to fruit.')
  })

  it('show on the Notes page by name, in catalog order', () => {
    const notes = { '2027': { general: '', plants: { 'custom-amaranth': { worked: 'Tall', change: '' } } } }
    expect(plantsForYear(notes, '2027', ['tomato', 'custom-tomatillo'], CATALOG)).toEqual([
      { id: 'custom-amaranth', name: 'amaranth' },
      { id: 'custom-tomatillo', name: 'Tomatillo' },
      { id: 'tomato', name: 'Tomato' },
    ])
  })

  it('match problems that affect any plant or seedlings started indoors', () => {
    const shown = problemsForPlants(PROBLEMS, ['custom-tomatillo'], CATALOG).map((p) => p.plants)
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.every((plants) => plants === 'all' || plants === 'started-indoors')).toBe(true)
    expect(shown).toContain('started-indoors')
    const sownOnly = problemsForPlants(PROBLEMS, ['custom-amaranth'], CATALOG).map((p) => p.plants)
    expect(sownOnly).not.toContain('started-indoors')
  })
})

describe('custom plants in storage', () => {
  class Memory implements StorageLike {
    data = new Map<string, string>()
    getItem(key: string) {
      return this.data.get(key) ?? null
    }
    setItem(key: string, value: string) {
      this.data.set(key, value)
    }
  }

  it('load from older saves without them as none', () => {
    expect(sanitizeState({ selectedPlantIds: ['tomato'] }).customPlants).toEqual([])
  })

  it('keep the choices of plants that exist, and drop the rest', () => {
    const state = sanitizeState({
      customPlants: [TOMATILLO, { id: 'custom-bad', name: '', feeding: 'light' }],
      selectedPlantIds: ['custom-tomatillo', 'custom-bad', 'custom-gone'],
      // Custom plants have no fall crop.
      fallCropPlantIds: ['custom-tomatillo', 'lettuce'],
    })
    expect(state.customPlants).toEqual([TOMATILLO])
    expect(state.selectedPlantIds).toEqual(['custom-tomatillo'])
    expect(state.fallCropPlantIds).toEqual(['lettuce'])
  })

  it('round trip through saving', () => {
    const storage = new Memory()
    const state = { ...defaultState(), customPlants: [TOMATILLO, CROCUS], selectedPlantIds: ['custom-crocus'] }
    saveState(state, storage)
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}').customPlants).toEqual([TOMATILLO, CROCUS])
    expect(loadState(storage)).toEqual(state)
  })

  it('never crash loading junk', () => {
    for (const junk of [null, 5, 'x', [null], [{ id: {} }], { a: 1 }]) {
      expect(sanitizeState({ customPlants: junk }).customPlants).toEqual([])
    }
  })
})
