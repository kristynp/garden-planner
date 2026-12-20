import { describe, expect, it } from 'vitest'
import { buildBackup, emptyBackupData, parseBackup, type BackupData } from './backup'
import {
  backupConflicts,
  hasChanges,
  hasNoUserData,
  mergeBackup,
  restoreSummary,
  sameConflicts,
} from './backupMerge'
import type { HydroPlantEntry } from './hydroponics'
import { emptySlots, type GrowUnit, type Slot } from './hydroUnits'
import type { Perennial } from './perennials'
import type { Plant } from './plants'
import { defaultState, type AppState } from './storage'

const catalog = (id: string): Slot => ({ kind: 'catalog', id })
const own = (id: string): Slot => ({ kind: 'entry', id })
const entry = (id: string, name: string, notes = ''): HydroPlantEntry => ({ id, name, notes })

function backup(fields: Partial<BackupData>): BackupData {
  return { ...emptyBackupData(), ...fields }
}

function state(fields: Partial<AppState>): AppState {
  return { ...defaultState(), ...fields }
}

function unit(id: string, name: string, slots: [number, Slot][] = [], size = 2): GrowUnit {
  const all = emptySlots({ levels: size, slotsPerLevel: size })
  for (const [i, slot] of slots) all[i] = slot
  return { id, name, nutrient: 'any', levels: size, slotsPerLevel: size, slots: all }
}

describe('lists', () => {
  it('joins chosen plants and done tasks, keeping mine first, and counts what’s new', () => {
    const current = state({
      selectedPlantIds: ['tomato', 'pea'],
      fallCropPlantIds: ['lettuce'],
      done: ['tomato-startIndoors-2027'],
    })
    const result = mergeBackup(
      current,
      backup({
        selectedPlantIds: ['pea', 'basil', 'lettuce'],
        fallCropPlantIds: ['lettuce', 'spinach'],
        done: ['tomato-startIndoors-2027', 'pea-directSow-2027'],
      }),
      'mine',
    )
    expect(result.state.selectedPlantIds).toEqual(['tomato', 'pea', 'basil', 'lettuce'])
    expect(result.state.fallCropPlantIds).toEqual(['lettuce', 'spinach'])
    expect(result.state.done).toEqual(['tomato-startIndoors-2027', 'pea-directSow-2027'])
    expect(result.conflicts).toEqual([])
    // Basil and spinach are new plants; lettuce was already in the garden (for fall).
    expect(result.changes.plants).toBe(2)
    expect(result.changes.doneTasks).toBe(1)
  })

  it('joins perennials, keeping mine first, counts the new ones and says so', () => {
    const current = state({ perennialIds: ['perennial-lilac'] })
    const result = mergeBackup(
      current,
      backup({
        perennialIds: ['perennial-iris', 'perennial-lilac'],
        done: ['perennial-iris-divide-2027'],
      }),
      'mine',
    )
    expect(result.state.perennialIds).toEqual(['perennial-lilac', 'perennial-iris'])
    expect(result.state.done).toEqual(['perennial-iris-divide-2027'])
    expect(result.conflicts).toEqual([])
    expect(result.changes.perennials).toBe(1)
    // Perennials aren't counted as plants.
    expect(result.changes.plants).toBe(0)
    expect(restoreSummary(result, 'mine')).toBe('Restored: 1 perennial, 1 done task.')
    const two = mergeBackup(state({}), backup({ perennialIds: ['perennial-iris', 'perennial-lilac'] }), 'mine')
    expect(restoreSummary(two, 'mine')).toBe('Restored: 2 perennials.')
  })

  it('names a perennial in a notes conflict', () => {
    const note = (worked: string) => ({
      '2027': { general: '', plants: { 'perennial-lilac': { worked, change: '' } } },
    })
    const result = mergeBackup(state({ notes: note('Mine') }), backup({ notes: note('Theirs') }), 'mine')
    expect(result.conflicts.map((c) => c.text)).toEqual(['Notes for Lilac, 2027'])
  })

  it('keeps the view and Show completed as they are here', () => {
    const current = state({ view: 'week', showCompleted: true })
    const result = mergeBackup(current, backup({}), 'backup')
    expect(result.state.view).toBe('week')
    expect(result.state.showCompleted).toBe(true)
  })
})

describe('settings', () => {
  it('fills in a frost date only the backup has, and keeps one only here', () => {
    const result = mergeBackup(
      state({ settings: { firstFrost: '2027-10-07' } }),
      backup({ settings: { lastFrost: '2027-05-05' } }),
      'mine',
    )
    expect(result.state.settings).toEqual({ lastFrost: '2027-05-05', firstFrost: '2027-10-07' })
    expect(result.conflicts).toEqual([])
    expect(result.changes.settings).toEqual(['last spring frost'])
  })

  it('does nothing for equal values', () => {
    const settings = { lastFrost: '2027-05-05' }
    const result = mergeBackup(
      state({ settings, fertilize: { enabled: true, everyWeeks: 2 } }),
      backup({ settings, fertilize: { enabled: true, everyWeeks: 2 } }),
      'backup',
    )
    expect(result.conflicts).toEqual([])
    expect(hasChanges(result.changes)).toBe(false)
  })

  it('reports different values as conflicts, settled by the choice', () => {
    const current = state({
      settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' },
      fertilize: { enabled: true, everyWeeks: 2 },
    })
    const theirs = backup({
      settings: { lastFrost: '2027-05-08', firstFrost: '2027-10-07' },
      fertilize: { enabled: false, everyWeeks: 3 },
    })
    expect(backupConflicts(current, theirs).map((c) => c.text)).toEqual([
      'Last spring frost: yours May 5, 2027; backup’s May 8, 2027',
      'Fertilizing reminders: yours on; backup’s off',
      'Fertilizing: yours every 2 weeks; backup’s every 3 weeks',
    ])
    const mine = mergeBackup(current, theirs, 'mine')
    expect(mine.state.settings).toEqual(current.settings)
    expect(mine.state.fertilize).toEqual(current.fertilize)
    expect(mine.changes.settings).toEqual([])
    const taken = mergeBackup(current, theirs, 'backup')
    expect(taken.state.settings).toEqual({ lastFrost: '2027-05-08', firstFrost: '2027-10-07' })
    expect(taken.state.fertilize).toEqual({ enabled: false, everyWeeks: 3 })
    expect(taken.changes.settings).toEqual(['last spring frost', 'fertilizing settings'])
  })

  it('uses only the fertilizing settings the backup has', () => {
    const current = state({ fertilize: { enabled: true, everyWeeks: 2 } })
    const result = mergeBackup(current, backup({ fertilize: { everyWeeks: 1 } }), 'backup')
    expect(result.state.fertilize).toEqual({ enabled: true, everyWeeks: 1 })
    expect(result.conflicts.map((c) => c.text)).toEqual([
      'Fertilizing: yours every 2 weeks; backup’s every week',
    ])
  })
})

describe('notes', () => {
  const current = state({
    notes: {
      '2025': { general: 'Mine', plants: { tomato: { worked: 'Cages', change: '' } } },
      '2026': { general: '', plants: { pea: { worked: '', change: 'Earlier' } } },
    },
  })

  it('adds new years and fills blanks without asking', () => {
    const result = mergeBackup(
      current,
      backup({
        notes: {
          '2024': { general: 'Old year', plants: {} },
          '2026': { general: 'Wet', plants: { kale: { worked: 'Good', change: '' } } },
          '2025': { general: ' ', plants: { tomato: { worked: 'Cages', change: '' } } },
        },
      }),
      'mine',
    )
    expect(result.conflicts).toEqual([])
    expect(result.state.notes).toEqual({
      '2024': { general: 'Old year', plants: {} },
      '2025': current.notes['2025'],
      '2026': {
        general: 'Wet',
        plants: { pea: { worked: '', change: 'Earlier' }, kale: { worked: 'Good', change: '' } },
      },
    })
    expect(result.changes.noteYears).toEqual(['2024', '2026'])
  })

  it('keeps my text when the backup’s is blank', () => {
    const result = mergeBackup(
      current,
      backup({ notes: { '2025': { general: '', plants: {} } } }),
      'backup',
    )
    expect(result.state.notes).toEqual(current.notes)
    expect(hasChanges(result.changes)).toBe(false)
  })

  it('reports different texts as conflicts, general notes and each plant', () => {
    const theirs = backup({
      notes: {
        '2025': { general: 'Theirs', plants: { tomato: { worked: 'Cages', change: 'More' } } },
        '2026': { general: '', plants: { pea: { worked: '', change: 'Earlier' } } },
      },
    })
    expect(backupConflicts(current, theirs).map((c) => c.text)).toEqual([
      'General notes, 2025',
      'Notes for Tomato, 2025',
    ])
    expect(mergeBackup(current, theirs, 'mine').state.notes).toEqual(current.notes)
    const taken = mergeBackup(current, theirs, 'backup')
    expect(taken.state.notes['2025']).toEqual(theirs.notes['2025'])
    expect(taken.changes.noteYears).toEqual(['2025'])
  })

  it('names a plant no longer in the catalog by its id, and keeps "__proto__" a plain key', () => {
    const text =
      '{"app":"garden-planner","kind":"notes","version":1,"notes":{"2026":{"general":"",' +
      '"plants":{"__proto__":{"worked":"Odd","change":""},"mystery":{"worked":"B","change":""}}}}}'
    const parsed = parseBackup(text)
    if (!parsed.ok) throw new Error('expected a good parse')
    const mine = state({ notes: { '2026': { general: '', plants: { mystery: { worked: 'A', change: '' } } } } })
    const result = mergeBackup(mine, parsed.data, 'mine')
    expect(result.conflicts.map((c) => c.text)).toEqual(['Notes for mystery, 2026'])
    const plants = result.state.notes['2026'].plants
    expect(Object.getPrototypeOf(plants)).toBe(Object.prototype)
    expect(Object.keys(plants).sort()).toEqual(['__proto__', 'mystery'])
  })
})

describe('hydroponics', () => {
  it('merges general notes and plants by name, adding new plants with their notes', () => {
    const current = state({
      hydroponics: {
        units: [],
        plants: [entry('p1', 'Lemon balm', ''), entry('p2', 'Basil', 'Mine')],
        notes: '',
      },
    })
    const theirs = backup({
      hydroponics: {
        units: [],
        plants: [entry('p1', 'lemon BALM', 'Spreads'), entry('p2', 'Basil', 'Theirs'), entry('p3', 'Shiso', 'New')],
        notes: 'Top off on Sundays.',
      },
    })
    expect(backupConflicts(current, theirs).map((c) => c.text)).toEqual(['Hydroponics notes for Basil'])
    const mine = mergeBackup(current, theirs, 'mine')
    expect(mine.state.hydroponics.notes).toBe('Top off on Sundays.')
    expect(mine.state.hydroponics.plants).toEqual([
      entry('p1', 'Lemon balm', 'Spreads'),
      entry('p2', 'Basil', 'Mine'),
      entry('p3', 'Shiso', 'New'),
    ])
    expect(mine.changes).toMatchObject({ hydroNotes: true, hydroPlants: 1 })
    const taken = mergeBackup(current, theirs, 'backup')
    expect(taken.state.hydroponics.plants[1]).toEqual(entry('p2', 'Basil', 'Theirs'))
  })

  it('reports different general notes as a conflict', () => {
    const current = state({ hydroponics: { units: [], plants: [], notes: 'Mine' } })
    const theirs = backup({ hydroponics: { units: [], plants: [], notes: 'Theirs' } })
    expect(backupConflicts(current, theirs).map((c) => c.text)).toEqual(['Hydroponics general notes'])
    expect(mergeBackup(current, theirs, 'backup').state.hydroponics.notes).toBe('Theirs')
  })
})

describe('hydroponic units', () => {
  it('adds a unit only in the backup with a new id, pointing its own-plant slots at the merged plants', () => {
    const current = state({
      hydroponics: {
        units: [unit('u1', 'Shelf'), unit('u4', 'Rack')],
        // Lemon balm is here already, under another id.
        plants: [entry('p1', 'Mint'), entry('p2', 'Lemon balm')],
        notes: '',
      },
    })
    const theirs = backup({
      hydroponics: {
        units: [unit('u1', 'Tower', [[0, own('p1')], [1, own('p2')], [2, catalog('basil')]])],
        plants: [entry('p1', 'Lemon balm'), entry('p2', 'Shiso')],
        notes: '',
      },
    })
    const result = mergeBackup(current, theirs, 'mine')
    expect(result.conflicts).toEqual([])
    const added = result.state.hydroponics.units[2]
    expect(added.id).toBe('u5')
    expect(added.name).toBe('Tower')
    // The backup's p1 (Lemon balm) is p2 here; its p2 (Shiso) is added as p3.
    expect(added.slots).toEqual([own('p2'), own('p3'), catalog('basil'), null])
    expect(result.state.hydroponics.plants.map((p) => [p.id, p.name])).toEqual([
      ['p1', 'Mint'],
      ['p2', 'Lemon balm'],
      ['p3', 'Shiso'],
    ])
    expect(result.changes.unitsAdded).toBe(1)
  })

  it('does nothing for a unit with the same name (any case) and the same everything', () => {
    const current = state({
      hydroponics: { units: [unit('u1', 'Tower', [[0, own('p1')]])], plants: [entry('p1', 'Shiso')], notes: '' },
    })
    const theirs = backup({
      hydroponics: { units: [unit('u9', 'TOWER', [[0, own('p5')]])], plants: [entry('p5', 'shiso')], notes: '' },
    })
    const result = mergeBackup(current, theirs, 'backup')
    expect(result.conflicts).toEqual([])
    expect(result.state.hydroponics.units).toEqual(current.hydroponics.units)
    expect(hasChanges(result.changes)).toBe(false)
  })

  it('reports a unit that differs as a conflict; the backup’s replaces mine whole, keeping my id', () => {
    const current = state({
      hydroponics: { units: [unit('u1', 'Tower', [[0, catalog('basil')]]), unit('u2', 'Shelf')], plants: [], notes: '' },
    })
    const bigger = unit('u7', 'tower', [[5, catalog('kale')]], 3)
    const theirs = backup({
      hydroponics: {
        units: [bigger, { ...unit('u8', 'Shelf'), nutrient: 'high' }, unit('u9', 'Shelf 2')],
        plants: [],
        notes: '',
      },
    })
    expect(backupConflicts(current, theirs).map((c) => c.text)).toEqual([
      'Unit “Tower”: different size',
      'Unit “Shelf”: different nutrient strength',
    ])
    const mine = mergeBackup(current, theirs, 'mine')
    expect(mine.state.hydroponics.units.slice(0, 2)).toEqual(current.hydroponics.units)
    expect(mine.changes).toMatchObject({ unitsAdded: 1, unitsReplaced: 0 })

    const taken = mergeBackup(current, theirs, 'backup')
    expect(taken.state.hydroponics.units[0]).toEqual({ ...bigger, id: 'u1' })
    expect(taken.state.hydroponics.units[1]).toMatchObject({ id: 'u2', nutrient: 'high' })
    expect(taken.state.hydroponics.units.map((u) => u.id)).toEqual(['u1', 'u2', 'u3'])
    expect(taken.changes).toMatchObject({ unitsAdded: 1, unitsReplaced: 2 })
  })

  it('says “plants” when only the slots differ', () => {
    const current = state({ hydroponics: { units: [unit('u1', 'Tower', [[0, catalog('basil')]])], plants: [], notes: '' } })
    const theirs = backup({ hydroponics: { units: [unit('u1', 'Tower', [[0, catalog('mint')]])], plants: [], notes: '' } })
    expect(backupConflicts(current, theirs).map((c) => c.text)).toEqual(['Unit “Tower”: different plants'])
  })
})

describe('old notes-only backups', () => {
  it('merge as partial backups under the same rules, leaving everything else alone', () => {
    const text = JSON.stringify({
      app: 'garden-planner',
      kind: 'notes',
      version: 2,
      notes: { '2026': { general: 'From the file', plants: {} } },
      hydroponics: { notes: '', plants: [{ id: 'p1', name: 'Shiso', notes: 'S' }] },
    })
    const parsed = parseBackup(text)
    if (!parsed.ok) throw new Error('expected a good parse')
    const current = state({
      settings: { lastFrost: '2027-05-05' },
      selectedPlantIds: ['tomato'],
      fertilize: { enabled: false, everyWeeks: 4 },
      hydroponics: { units: [unit('u1', 'Tower')], plants: [], notes: '' },
    })
    const result = mergeBackup(current, parsed.data, 'mine')
    expect(result.conflicts).toEqual([])
    expect(result.state).toEqual({
      ...current,
      notes: { '2026': { general: 'From the file', plants: {} } },
      hydroponics: { units: current.hydroponics.units, plants: [entry('p1', 'Shiso', 'S')], notes: '' },
    })
  })
})

describe('checking again at confirm time', () => {
  it('finds new conflicts after the user types, and none once the clash is gone', () => {
    const theirs = backup({
      notes: { '2025': { general: 'Theirs', plants: {} }, '2026': { general: 'Theirs too', plants: {} } },
    })
    const before = state({ notes: { '2025': { general: 'Mine', plants: {} } } })
    const asked = backupConflicts(before, theirs)
    expect(asked.map((c) => c.text)).toEqual(['General notes, 2025'])

    // While the question is open, the user types notes for 2026.
    const typed = state({
      notes: { '2025': { general: 'Mine', plants: {} }, '2026': { general: 'New', plants: {} } },
    })
    const now = backupConflicts(typed, theirs)
    expect(now.map((c) => c.text)).toEqual(['General notes, 2025', 'General notes, 2026'])
    expect(sameConflicts(asked, now)).toBe(false)
    expect(sameConflicts(asked, [...asked])).toBe(true)
    // Settling with "Keep mine" never loses what was typed.
    expect(mergeBackup(typed, theirs, 'mine').state.notes['2026'].general).toBe('New')

    // Or they emptied 2025, so nothing conflicts any more.
    expect(backupConflicts(state({}), theirs)).toEqual([])
  })
})

describe('restoreSummary', () => {
  it('lists what changed and how conflicts were settled', () => {
    const current = state({
      settings: { lastFrost: '2027-05-05' },
      notes: { '2025': { general: 'Mine', plants: {} } },
    })
    const theirs = backup({
      settings: { lastFrost: '2027-05-08' },
      selectedPlantIds: ['tomato', 'pea', 'basil'],
      notes: { '2025': { general: 'Theirs', plants: {} }, '2024': { general: 'A', plants: {} }, '2023': { general: 'B', plants: {} } },
      hydroponics: { units: [unit('u1', 'Tower')], plants: [], notes: '' },
    })
    expect(restoreSummary(mergeBackup(current, theirs, 'mine'), 'mine')).toBe(
      'Restored: 3 plants, notes for 2 years, 1 hydroponic unit added; 2 conflicts kept as yours.',
    )
    expect(restoreSummary(mergeBackup(current, theirs, 'backup'), 'backup')).toBe(
      'Restored: 3 plants, last spring frost, notes for 3 years, 1 hydroponic unit added; 2 conflicts replaced with the backup’s.',
    )
  })

  it('uses the singular, and says when there’s nothing new', () => {
    const one = mergeBackup(
      state({}),
      backup({
        selectedPlantIds: ['tomato'],
        done: ['tomato-startIndoors-2027'],
        notes: { '2026': { general: 'A', plants: {} } },
        hydroponics: { units: [], plants: [entry('p1', 'Shiso')], notes: 'x' },
      }),
      'mine',
    )
    expect(restoreSummary(one, 'mine')).toBe(
      'Restored: 1 plant, 1 done task, notes for 1 year, hydroponics notes, 1 hydroponic plant.',
    )
    expect(restoreSummary(mergeBackup(state({}), backup({}), 'mine'), 'mine')).toBe(
      'Nothing to restore: you already have everything in that backup.',
    )
    const clash = state({ settings: { lastFrost: '2027-05-05' } })
    expect(
      restoreSummary(mergeBackup(clash, backup({ settings: { lastFrost: '2027-05-01' } }), 'mine'), 'mine'),
    ).toBe('Nothing new in that backup; 1 conflict kept as yours.')
  })
})

describe('hasNoUserData', () => {
  it('is true for the default state, even with another view or Show completed', () => {
    expect(hasNoUserData(defaultState())).toBe(true)
    expect(hasNoUserData(state({ view: 'month', showCompleted: true }))).toBe(true)
    // Blank notes being typed don't count.
    expect(
      hasNoUserData(
        state({
          notes: { '2026': { general: ' ', plants: { pea: { worked: '', change: '' } } } },
          hydroponics: { units: [], plants: [], notes: '  ' },
        }),
      ),
    ).toBe(true)
  })

  it.each<[string, Partial<AppState>]>([
    ['a last frost', { settings: { lastFrost: '2027-05-05' } }],
    ['a first frost', { settings: { firstFrost: '2027-10-07' } }],
    ['a spring plant', { selectedPlantIds: ['tomato'] }],
    ['a fall crop', { fallCropPlantIds: ['lettuce'] }],
    ['a perennial', { perennialIds: ['perennial-lilac'] }],
    ['a done task', { done: ['tomato-startIndoors-2027'] }],
    ['fertilizing turned off', { fertilize: { enabled: false, everyWeeks: 2 } }],
    ['another fertilizing interval', { fertilize: { enabled: true, everyWeeks: 3 } }],
    ['notes', { notes: { '2026': { general: 'Hi', plants: {} } } }],
    ['a hydroponic unit', { hydroponics: { units: [unit('u1', 'Tower')], plants: [], notes: '' } }],
    ['a hydroponic plant', { hydroponics: { units: [], plants: [entry('p1', 'Shiso')], notes: '' } }],
    ['hydroponics notes', { hydroponics: { units: [], plants: [], notes: 'Hi' } }],
    [
      'a custom plant',
      { customPlants: [{ id: 'custom-x', name: 'X', feeding: 'light', directSow: { from: 0, to: 1 } }] },
    ],
    [
      'a perennial of your own',
      {
        customPerennials: [
          { id: 'perennial-custom-x', name: 'X', notes: '', care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: 0, to: 1 } }] },
        ],
      },
    ],
  ])('is false with %s', (_, fields) => {
    expect(hasNoUserData(state(fields))).toBe(false)
  })
})

describe('custom plants', () => {
  const TOMATILLO: Plant = {
    id: 'custom-tomatillo',
    name: 'Tomatillo',
    feeding: 'heavy',
    startIndoors: { from: -8, to: -6 },
    transplant: { from: 1, to: 2 },
  }
  const AMARANTH: Plant = { id: 'custom-amaranth', name: 'Amaranth', feeding: 'light', directSow: { from: 1, to: 3 } }

  it('adds the backup’s plants by id, with their choices, done tasks and notes', () => {
    const current = state({ customPlants: [TOMATILLO], selectedPlantIds: ['custom-tomatillo'] })
    const result = mergeBackup(
      current,
      backup({
        customPlants: [TOMATILLO, AMARANTH],
        selectedPlantIds: ['custom-amaranth'],
        done: ['custom-amaranth-directSow-2027'],
        notes: { '2027': { general: '', plants: { 'custom-amaranth': { worked: 'Tall', change: '' } } } },
      }),
      'mine',
    )
    expect(result.conflicts).toEqual([])
    expect(result.state.customPlants).toEqual([TOMATILLO, AMARANTH])
    expect(result.state.selectedPlantIds).toEqual(['custom-tomatillo', 'custom-amaranth'])
    expect(result.state.done).toEqual(['custom-amaranth-directSow-2027'])
    expect(result.changes.customPlantsAdded).toBe(1)
    expect(restoreSummary(result, 'mine')).toBe(
      'Restored: 1 plant of your own, 1 plant, 1 done task, notes for 1 year.',
    )
  })

  it('makes a plant with the same id but different content a conflict, settled by the choice', () => {
    const theirs = { ...TOMATILLO, name: 'Husk tomato', transplant: { from: 2, to: 3 } }
    const current = state({ customPlants: [TOMATILLO, AMARANTH] })
    const data = backup({ customPlants: [theirs] })
    expect(backupConflicts(current, data)).toEqual([
      { key: 'customPlant:custom-tomatillo', text: 'Your plant “Tomatillo”: different name and timings' },
    ])
    const mine = mergeBackup(current, data, 'mine')
    expect(mine.state.customPlants).toEqual([TOMATILLO, AMARANTH])
    expect(hasChanges(mine.changes)).toBe(false)
    const taken = mergeBackup(current, data, 'backup')
    expect(taken.state.customPlants).toEqual([theirs, AMARANTH])
    expect(taken.changes.customPlantsReplaced).toBe(1)
    expect(restoreSummary(taken, 'backup')).toBe(
      'Restored: 1 plant of your own replaced; 1 conflict replaced with the backup’s.',
    )
  })

  it('lists every difference, and none for the same plant', () => {
    const current = state({ customPlants: [TOMATILLO] })
    const changed = { ...TOMATILLO, name: 'X', feeding: 'light' as const, notes: 'New', startIndoors: { from: -9, to: -6 } }
    expect(backupConflicts(current, backup({ customPlants: [changed] }))[0].text).toBe(
      'Your plant “Tomatillo”: different name, feeding, timings and notes',
    )
    expect(backupConflicts(current, backup({ customPlants: [{ ...TOMATILLO }] }))).toEqual([])
  })

  it('names custom plants in notes conflicts', () => {
    const notes = (worked: string) => ({ '2027': { general: '', plants: { 'custom-amaranth': { worked, change: '' } } } })
    const current = state({ customPlants: [AMARANTH], notes: notes('Mine') })
    expect(backupConflicts(current, backup({ notes: notes('Theirs') }))).toEqual([
      { key: 'notes:2027:plant:custom-amaranth', text: 'Notes for Amaranth, 2027' },
    ])
  })

  it('renames a backup plant whose name is taken here by another id', () => {
    const husk = { ...AMARANTH, id: 'custom-husk', name: 'tomatillo' }
    const result = mergeBackup(state({ customPlants: [TOMATILLO] }), backup({ customPlants: [husk] }), 'mine')
    expect(result.state.customPlants.map((p) => [p.id, p.name])).toEqual([
      ['custom-tomatillo', 'Tomatillo'],
      ['custom-husk', 'tomatillo (2)'],
    ])
  })

  it('round trips through a version 4 backup file', () => {
    const current = state({ customPlants: [TOMATILLO], selectedPlantIds: ['custom-tomatillo'] })
    const parsed = parseBackup(buildBackup(current, '2026-12-19'))
    if (!parsed.ok) throw new Error('expected a good parse')
    const result = mergeBackup(defaultState(), parsed.data, 'backup')
    expect(result.state.customPlants).toEqual([TOMATILLO])
    expect(result.state.selectedPlantIds).toEqual(['custom-tomatillo'])
  })
})

describe('custom perennials', () => {
  const ROSE: Perennial = {
    id: 'perennial-custom-rose',
    name: 'Rose',
    notes: 'Feed in spring.',
    care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 } }],
  }
  const PEONY: Perennial = {
    id: 'perennial-custom-peony',
    name: 'Peony',
    notes: '',
    care: [
      { action: 'cutBack', relativeTo: 'firstFrost', weeks: { from: 0, to: 2 } },
      { action: 'divide', relativeTo: 'firstFrost', weeks: { from: -6, to: -4 }, everyYears: { from: 5, to: 10 } },
    ],
  }

  it('adds the backup’s perennials by id, with their choices, done tasks and notes', () => {
    const current = state({ customPerennials: [ROSE], perennialIds: ['perennial-custom-rose'] })
    const result = mergeBackup(
      current,
      backup({
        customPerennials: [ROSE, PEONY],
        perennialIds: ['perennial-custom-peony'],
        done: ['perennial-custom-peony-cutBack-2027'],
        notes: { '2027': { general: '', plants: { 'perennial-custom-peony': { worked: 'Big', change: '' } } } },
      }),
      'mine',
    )
    expect(result.conflicts).toEqual([])
    expect(result.state.customPerennials).toEqual([ROSE, PEONY])
    expect(result.state.perennialIds).toEqual(['perennial-custom-rose', 'perennial-custom-peony'])
    expect(result.state.done).toEqual(['perennial-custom-peony-cutBack-2027'])
    expect(result.changes.customPerennialsAdded).toBe(1)
    expect(restoreSummary(result, 'mine')).toBe(
      'Restored: 1 perennial of your own, 1 perennial, 1 done task, notes for 1 year.',
    )
    const two = mergeBackup(state({}), backup({ customPerennials: [ROSE, PEONY] }), 'mine')
    expect(restoreSummary(two, 'mine')).toBe('Restored: 2 perennials of your own.')
  })

  it('makes a perennial with the same id but different content a conflict, settled by the choice', () => {
    const theirs: Perennial = {
      ...ROSE,
      name: 'Climbing rose',
      care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: -3, to: -2 } }],
    }
    const current = state({ customPerennials: [ROSE, PEONY] })
    const data = backup({ customPerennials: [theirs] })
    expect(backupConflicts(current, data)).toEqual([
      { key: 'customPerennial:perennial-custom-rose', text: 'Your perennial “Rose”: different name and care tasks' },
    ])
    const mine = mergeBackup(current, data, 'mine')
    expect(mine.state.customPerennials).toEqual([ROSE, PEONY])
    expect(hasChanges(mine.changes)).toBe(false)
    const taken = mergeBackup(current, data, 'backup')
    expect(taken.state.customPerennials).toEqual([theirs, PEONY])
    expect(taken.changes.customPerennialsReplaced).toBe(1)
    expect(restoreSummary(taken, 'backup')).toBe(
      'Restored: 1 perennial of your own replaced; 1 conflict replaced with the backup’s.',
    )
  })

  it('lists every difference, and none for the same perennial', () => {
    const current = state({ customPerennials: [PEONY] })
    const detail = { ...PEONY, care: [PEONY.care[0], { ...PEONY.care[1], detail: 'if crowded' }] }
    expect(backupConflicts(current, backup({ customPerennials: [{ ...detail, name: 'P', notes: 'N' }] }))[0].text).toBe(
      'Your perennial “Peony”: different name, care tasks and notes',
    )
    // Task order counts, so a reordered list is a difference too.
    const reordered = { ...PEONY, care: [PEONY.care[1], PEONY.care[0]] }
    expect(backupConflicts(current, backup({ customPerennials: [reordered] }))).toHaveLength(1)
    expect(backupConflicts(current, backup({ customPerennials: [structuredClone(PEONY)] }))).toEqual([])
  })

  it('names custom perennials in notes conflicts', () => {
    const notes = (worked: string) => ({ '2027': { general: '', plants: { 'perennial-custom-rose': { worked, change: '' } } } })
    const current = state({ customPerennials: [ROSE], notes: notes('Mine') })
    expect(backupConflicts(current, backup({ notes: notes('Theirs'), customPerennials: [ROSE] }))).toEqual([
      { key: 'notes:2027:plant:perennial-custom-rose', text: 'Notes for Rose, 2027' },
    ])
  })

  it('renames a backup perennial whose name is taken here by another id, or by a built-in', () => {
    const other = { ...PEONY, id: 'perennial-custom-other', name: 'rose' }
    const lilac = { ...PEONY, id: 'perennial-custom-lilac', name: 'Lilac' }
    const result = mergeBackup(state({ customPerennials: [ROSE] }), backup({ customPerennials: [other, lilac] }), 'mine')
    expect(result.state.customPerennials.map((p) => [p.id, p.name])).toEqual([
      ['perennial-custom-rose', 'Rose'],
      ['perennial-custom-other', 'rose (2)'],
      ['perennial-custom-lilac', 'Lilac (2)'],
    ])
  })

  it('round trips through a version 6 backup file', () => {
    const current = state({
      customPerennials: [ROSE],
      perennialIds: ['perennial-custom-rose'],
      done: ['perennial-custom-rose-prune-2027'],
    })
    const parsed = parseBackup(buildBackup(current, '2026-12-19'))
    if (!parsed.ok) throw new Error('expected a good parse')
    const result = mergeBackup(defaultState(), parsed.data, 'backup')
    expect(result.state.customPerennials).toEqual([ROSE])
    expect(result.state.perennialIds).toEqual(['perennial-custom-rose'])
    expect(result.state.done).toEqual(['perennial-custom-rose-prune-2027'])
  })
})
