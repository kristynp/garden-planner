import { describe, expect, it } from 'vitest'
import type { FrostLookupCache } from './frostLookup'
import {
  defaultState,
  FROST_LOOKUP_KEY,
  loadFrostLookupCache,
  loadState,
  saveFrostLookupCache,
  saveState,
  STORAGE_KEY,
  type AppState,
  type StorageLike,
} from './storage'
import { MAX_NOTE_LENGTH } from './notes'
import { defaultHydroponics, type HydroponicsState } from './hydroponics'
import { emptySlots } from './hydroUnits'

class MemoryStorage implements StorageLike {
  private data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
}

function storageWith(value: unknown): MemoryStorage {
  const storage = new MemoryStorage()
  storage.setItem(STORAGE_KEY, typeof value === 'string' ? value : JSON.stringify(value))
  return storage
}

const DEFAULTS: AppState = {
  settings: {},
  selectedPlantIds: [],
  fallCropPlantIds: [],
  perennialIds: [],
  view: 'list',
  done: [],
  showCompleted: false,
  notes: {},
  fertilize: { enabled: true, everyWeeks: 2 },
  hydroponics: { units: [], plants: [], notes: '' },
  customPlants: [],
  customPerennials: [],
}

describe('defaultState', () => {
  it('has no frost dates, nothing selected or done, and the list view', () => {
    expect(defaultState()).toEqual(DEFAULTS)
  })

  it('returns a fresh object each time', () => {
    const a = defaultState()
    a.selectedPlantIds.push('tomato')
    expect(defaultState().selectedPlantIds).toEqual([])
  })
})

describe('saveState / loadState', () => {
  it('round trips a full state', () => {
    const storage = new MemoryStorage()
    const state: AppState = {
      settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' },
      selectedPlantIds: ['tomato', 'garlic', 'lettuce', 'custom-tomatillo'],
      fallCropPlantIds: ['lettuce', 'broccoli'],
      perennialIds: ['perennial-iris', 'perennial-lilac', 'perennial-custom-rose'],
      view: 'month',
      done: [
        'tomato-startIndoors-2027',
        'garlic-fallPlant-2027',
        'perennial-iris-divide-2027',
        'perennial-custom-rose-prune-2027',
      ],
      showCompleted: true,
      notes: {
        '2026': { general: 'Wet spring.', plants: { tomato: { worked: 'Cages', change: '' } } },
        '2027': { general: '', plants: { garlic: { worked: '', change: 'Plant\ndeeper' } } },
      },
      fertilize: { enabled: false, everyWeeks: 5 },
      hydroponics: {
        units: [
          {
            id: 'u1',
            name: 'Kitchen tower',
            nutrient: 'low',
            levels: 2,
            slotsPerLevel: 3,
            slots: [{ kind: 'catalog', id: 'basil' }, null, null, null, null, null],
          },
        ],
        plants: [{ id: 'p1', name: 'Shiso', notes: 'Bolted\nfast' }],
        notes: 'Pump\nreplaced',
      },
      customPlants: [
        {
          id: 'custom-tomatillo',
          name: 'Tomatillo',
          feeding: 'heavy',
          startIndoors: { from: -8, to: -6 },
          transplant: { from: 1, to: 2 },
          notes: 'Plant two.',
        },
      ],
      customPerennials: [
        {
          id: 'perennial-custom-rose',
          name: 'Rose',
          notes: '',
          care: [
            { action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 } },
            {
              action: 'mulch',
              relativeTo: 'firstFrost',
              weeks: { from: 0, to: 2 },
              everyYears: { from: 2, to: 3 },
              detail: 'over the graft',
            },
          ],
        },
      ],
    }
    expect(saveState(state, storage)).toBe(true)
    expect(loadState(storage)).toEqual(state)
  })

  it('round trips a state with no frost dates', () => {
    const storage = new MemoryStorage()
    const state: AppState = {
      settings: {},
      selectedPlantIds: [],
      fallCropPlantIds: [],
      perennialIds: [],
      view: 'list',
      done: [],
      showCompleted: false,
      notes: {},
      fertilize: { enabled: true, everyWeeks: 2 },
      hydroponics: defaultHydroponics(),
      customPlants: [],
      customPerennials: [],
    }
    saveState(state, storage)
    expect(loadState(storage)).toEqual(state)
  })

  it('round trips a leap day', () => {
    const storage = new MemoryStorage()
    const state: AppState = {
      settings: { lastFrost: '2028-02-29' },
      selectedPlantIds: [],
      fallCropPlantIds: [],
      perennialIds: [],
      view: 'list',
      done: [],
      showCompleted: false,
      notes: {},
      fertilize: { enabled: true, everyWeeks: 2 },
      hydroponics: defaultHydroponics(),
      customPlants: [],
      customPerennials: [],
    }
    saveState(state, storage)
    expect(loadState(storage)).toEqual(state)
  })

  it('stores under the versioned key', () => {
    const storage = new MemoryStorage()
    saveState(defaultState(), storage)
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull()
    expect(STORAGE_KEY).toBe('garden-planner:v1')
  })

  it('returns false instead of throwing when setItem fails', () => {
    const full: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(saveState(defaultState(), full)).toBe(false)
  })

  it('returns false when there is no storage', () => {
    expect(saveState(defaultState(), undefined)).toBe(false)
  })
})

describe('loadState fallbacks', () => {
  it('returns defaults when nothing is stored', () => {
    expect(loadState(new MemoryStorage())).toEqual(DEFAULTS)
  })

  it('returns defaults when there is no storage', () => {
    expect(loadState(undefined)).toEqual(DEFAULTS)
  })

  it('returns defaults when getItem throws', () => {
    const blocked: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {},
    }
    expect(loadState(blocked)).toEqual(DEFAULTS)
  })

  it.each(['{not json', '', 'undefined'])('returns defaults for corrupt JSON %j', (text) => {
    expect(loadState(storageWith(text))).toEqual(DEFAULTS)
  })

  it.each([null, 42, 'a string', [1, 2], true])(
    'returns defaults for a non-object value %j',
    (value) => {
      expect(loadState(storageWith(value))).toEqual(DEFAULTS)
    },
  )

  it('returns defaults when settings is not an object', () => {
    expect(loadState(storageWith({ settings: 'x', selectedPlantIds: 'tomato' }))).toEqual(
      DEFAULTS,
    )
  })

  it.each([
    ['not a date', 'tomorrow'],
    ['wrong format', '5/5/2027'],
    ['impossible day', '2027-02-30'],
    ['non-leap Feb 29', '2027-02-29'],
    ['number', 20270505],
  ])('drops an invalid last frost (%s)', (_label, lastFrost) => {
    const state = loadState(storageWith({ settings: { lastFrost, firstFrost: '2027-10-07' } }))
    expect(state.settings).toEqual({ firstFrost: '2027-10-07' })
  })

  it('drops an invalid first frost but keeps a valid last frost', () => {
    const state = loadState(
      storageWith({ settings: { lastFrost: '2027-05-05', firstFrost: '2027-13-01' } }),
    )
    expect(state.settings).toEqual({ lastFrost: '2027-05-05' })
  })

  it('drops unknown, non-string and duplicate plant ids, keeping known ones in order', () => {
    const state = loadState(
      storageWith({ selectedPlantIds: ['garlic', 'kudzu', 7, null, 'tomato', 'garlic'] }),
    )
    expect(state.selectedPlantIds).toEqual(['garlic', 'tomato'])
  })

  it('uses an empty selection when selectedPlantIds is not an array', () => {
    const state = loadState(
      storageWith({ settings: { lastFrost: '2027-05-05' }, selectedPlantIds: { tomato: true } }),
    )
    expect(state).toEqual({ ...DEFAULTS, settings: { lastFrost: '2027-05-05' } })
  })
})

describe('fall crops', () => {
  it('loads saves from before fall crops existed with no fall crops', () => {
    const state = loadState(
      storageWith({ settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['lettuce'] }),
    )
    expect(state.fallCropPlantIds).toEqual([])
    expect(state.selectedPlantIds).toEqual(['lettuce'])
  })

  it('drops unknown ids, plants without a fall crop, non-strings and duplicates', () => {
    const state = loadState(
      storageWith({
        fallCropPlantIds: ['lettuce', 'kudzu', 'tomato', 'garlic', 7, null, 'broccoli', 'lettuce'],
      }),
    )
    expect(state.fallCropPlantIds).toEqual(['lettuce', 'broccoli'])
  })

  it('uses no fall crops when the field is not an array', () => {
    expect(loadState(storageWith({ fallCropPlantIds: 'lettuce' })).fallCropPlantIds).toEqual([])
  })

  it('keeps an opt-in for a plant that is not selected (a fall-only planting)', () => {
    const storage = new MemoryStorage()
    saveState({ ...defaultState(), selectedPlantIds: [], fallCropPlantIds: ['pea'] }, storage)
    expect(loadState(storage).fallCropPlantIds).toEqual(['pea'])
  })

  it('loads an older save with an opt-in kept for an unselected plant unchanged', () => {
    // Saved before Spring and Fall were separate: lettuce unticked, its fall crop kept.
    // The fields load as they were; that now means lettuce is grown in fall only.
    const state = loadState(
      storageWith({
        settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' },
        selectedPlantIds: ['tomato', 'garlic'],
        fallCropPlantIds: ['lettuce', 'broccoli'],
      }),
    )
    expect(state.selectedPlantIds).toEqual(['tomato', 'garlic'])
    expect(state.fallCropPlantIds).toEqual(['lettuce', 'broccoli'])
  })
})

describe('old saves with a safety buffer', () => {
  // A real save from before the buffer was removed: every field set, buffer included.
  const OLD_SAVE = {
    settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07', safetyBufferDays: 14 },
    selectedPlantIds: ['tomato', 'garlic', 'pea'],
    view: 'week',
    done: ['tomato-startIndoors-2027', 'garlic-fallPlant-2027'],
    showCompleted: true,
  }

  it('loads, ignoring the buffer and keeping everything else', () => {
    expect(loadState(storageWith(OLD_SAVE))).toEqual({
      settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' },
      selectedPlantIds: ['tomato', 'garlic', 'pea'],
      fallCropPlantIds: [],
      perennialIds: [],
      view: 'week',
      done: ['tomato-startIndoors-2027', 'garlic-fallPlant-2027'],
      showCompleted: true,
      notes: {},
      fertilize: { enabled: true, everyWeeks: 2 },
      hydroponics: defaultHydroponics(),
      customPlants: [],
      customPerennials: [],
    })
  })

  it('drops the buffer the next time state is saved', () => {
    const storage = storageWith(OLD_SAVE)
    saveState(loadState(storage), storage)
    const saved: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved).toMatchObject({ settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' } })
    expect(JSON.stringify(saved)).not.toContain('safetyBufferDays')
  })
})

describe('view', () => {
  it('loads data saved before the view field existed, defaulting to list', () => {
    const state = loadState(
      storageWith({
        settings: { lastFrost: '2027-05-05' },
        selectedPlantIds: ['tomato'],
      }),
    )
    expect(state).toEqual({
      settings: { lastFrost: '2027-05-05' },
      selectedPlantIds: ['tomato'],
      fallCropPlantIds: [],
      perennialIds: [],
      view: 'list',
      done: [],
      showCompleted: false,
      notes: {},
      fertilize: { enabled: true, everyWeeks: 2 },
      hydroponics: defaultHydroponics(),
      customPlants: [],
      customPerennials: [],
    })
  })

  it.each(['list', 'week', 'month'] as const)('keeps a stored %j view', (view) => {
    expect(loadState(storageWith({ view })).view).toBe(view)
  })

  it.each(['week', 'month'] as const)('round trips the %j view', (view) => {
    const storage = new MemoryStorage()
    saveState({ ...defaultState(), view }, storage)
    expect(loadState(storage).view).toBe(view)
  })

  it('migrates the old "calendar" view to "month", keeping the other fields', () => {
    const state = loadState(storageWith({ selectedPlantIds: ['garlic'], view: 'calendar' }))
    expect(state.view).toBe('month')
    expect(state.selectedPlantIds).toEqual(['garlic'])
  })

  it.each(['grid', 'Calendar', 'Week', 'MONTH', '', null, 1, ['calendar'], ['week'], { calendar: true }])(
    'falls back to list for an invalid view %j, keeping the other fields',
    (view) => {
      const state = loadState(storageWith({ selectedPlantIds: ['garlic'], view }))
      expect(state.view).toBe('list')
      expect(state.selectedPlantIds).toEqual(['garlic'])
    },
  )

  it('saves the view', () => {
    const storage = new MemoryStorage()
    saveState({ ...defaultState(), view: 'week' }, storage)
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({ view: 'week' })
  })
})

describe('done and showCompleted', () => {
  it('loads data saved before these fields existed with nothing done and completed hidden', () => {
    const state = loadState(
      storageWith({
        settings: { lastFrost: '2027-05-05' },
        selectedPlantIds: ['tomato'],
        view: 'month',
      }),
    )
    expect(state).toEqual({
      settings: { lastFrost: '2027-05-05' },
      selectedPlantIds: ['tomato'],
      fallCropPlantIds: [],
      perennialIds: [],
      view: 'month',
      done: [],
      showCompleted: false,
      notes: {},
      fertilize: { enabled: true, everyWeeks: 2 },
      hydroponics: defaultHydroponics(),
      customPlants: [],
      customPerennials: [],
    })
  })

  it('round trips done keys and showCompleted', () => {
    const storage = new MemoryStorage()
    const state: AppState = {
      ...defaultState(),
      done: ['tomato-startIndoors-2027', 'tomato-hardenOff-2026'],
      showCompleted: true,
    }
    saveState(state, storage)
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({
      done: ['tomato-startIndoors-2027', 'tomato-hardenOff-2026'],
      showCompleted: true,
    })
    expect(loadState(storage)).toEqual(state)
  })

  it('drops invalid and duplicate done entries, keeping valid ones in order', () => {
    const state = loadState(
      storageWith({
        selectedPlantIds: ['tomato'],
        done: [
          'tomato-startIndoors-2027',
          7,
          null,
          '',
          'tomato-sprout-2027',
          { key: 'pea-directSow-2027' },
          'pea-directSow-2027',
          'tomato-startIndoors-2027',
        ],
      }),
    )
    expect(state.done).toEqual(['tomato-startIndoors-2027', 'pea-directSow-2027'])
    expect(state.selectedPlantIds).toEqual(['tomato'])
  })

  it.each(['tomato-startIndoors-2027', { a: 1 }, null, 3])(
    'uses no done tasks when done is not an array (%j), keeping the other fields',
    (done) => {
      const state = loadState(storageWith({ selectedPlantIds: ['garlic'], showCompleted: true, done }))
      expect(state.done).toEqual([])
      expect(state.selectedPlantIds).toEqual(['garlic'])
      expect(state.showCompleted).toBe(true)
    },
  )

  it.each(['true', 1, 0, null, [true], { on: true }])(
    'ignores a non-boolean showCompleted %j, keeping the other fields',
    (showCompleted) => {
      const state = loadState(
        storageWith({ done: ['tomato-startIndoors-2027'], view: 'week', showCompleted }),
      )
      expect(state.showCompleted).toBe(false)
      expect(state.done).toEqual(['tomato-startIndoors-2027'])
      expect(state.view).toBe('week')
    },
  )
})

describe('notes', () => {
  const NOTE = { worked: 'Cages held up', change: 'Start a week later\nand thin more' }

  it('loads saves from before notes existed with no notes, keeping the other fields', () => {
    const state = loadState(
      storageWith({ settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] }),
    )
    expect(state.notes).toEqual({})
    expect(state.selectedPlantIds).toEqual(['tomato'])
  })

  it('round trips notes, line breaks included', () => {
    const storage = new MemoryStorage()
    const notes = {
      '2026': { general: 'Late frost.\nWet June.', plants: { tomato: NOTE } },
      '2027': { general: '', plants: { garlic: { worked: '', change: 'Mulch more' } } },
    }
    saveState({ ...defaultState(), notes }, storage)
    expect(loadState(storage).notes).toEqual(notes)
  })

  it('prunes empty plants and years when saving', () => {
    const storage = new MemoryStorage()
    saveState(
      {
        ...defaultState(),
        notes: {
          '2025': { general: '  ', plants: { pea: { worked: '', change: '' } } },
          '2026': { general: '', plants: { tomato: NOTE, pea: { worked: '', change: ' ' } } },
        },
      },
      storage,
    )
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as { notes: unknown }
    expect(saved.notes).toEqual({ '2026': { general: '', plants: { tomato: NOTE } } })
  })

  it('keeps notes for plant ids that are not in the catalog', () => {
    const notes = { '2026': { general: '', plants: { kudzu: NOTE, tomato: NOTE } } }
    expect(loadState(storageWith({ notes })).notes).toEqual(notes)
  })

  it.each(['26', '02026', 'abcd', '2026 ', '', 'year'])('drops the invalid year %j', (year) => {
    const state = loadState(
      storageWith({ notes: { [year]: { general: 'x', plants: {} }, '2027': { general: 'ok', plants: {} } } }),
    )
    expect(state.notes).toEqual({ '2027': { general: 'ok', plants: {} } })
  })

  it.each([null, 'notes', 42, ['2026'], true])('uses no notes when notes is %j', (notes) => {
    const state = loadState(storageWith({ selectedPlantIds: ['tomato'], notes }))
    expect(state.notes).toEqual({})
    expect(state.selectedPlantIds).toEqual(['tomato'])
  })

  it('drops fields and entries of the wrong type, keeping the rest', () => {
    const state = loadState(
      storageWith({
        notes: {
          '2024': 'not an object',
          '2025': ['general'],
          '2026': {
            general: 42,
            plants: {
              tomato: { worked: 'Kept', change: ['no'] },
              pepper: 'a string',
              pea: null,
              bean: { worked: 7, change: false },
            },
          },
          '2027': { general: 'Kept too', plants: 'not an object' },
        },
      }),
    )
    expect(state.notes).toEqual({
      '2026': { general: '', plants: { tomato: { worked: 'Kept', change: '' } } },
      '2027': { general: 'Kept too', plants: {} },
    })
  })

  it('caps each text field at MAX_NOTE_LENGTH characters', () => {
    const long = 'a'.repeat(MAX_NOTE_LENGTH + 50)
    const state = loadState(
      storageWith({ notes: { '2026': { general: long, plants: { tomato: { worked: long, change: 'ok' } } } } }),
    )
    const year = state.notes['2026']
    expect(year.general).toHaveLength(MAX_NOTE_LENGTH)
    expect(year.plants.tomato.worked).toHaveLength(MAX_NOTE_LENGTH)
    expect(year.plants.tomato.change).toBe('ok')
  })

  it('keeps a "__proto__" plant id as plain data', () => {
    const state = loadState(
      storageWith('{"notes":{"2026":{"general":"","plants":{"__proto__":{"worked":"x","change":""}}}}}'),
    )
    const plants = state.notes['2026'].plants
    expect(Object.getPrototypeOf(plants)).toBe(Object.prototype)
    expect(Object.keys(plants)).toEqual(['__proto__'])
  })
})

describe('frost lookup cache', () => {
  const cache: FrostLookupCache = {
    zip: '80202',
    fetchedOn: '2026-12-07',
    station: {
      id: 'USC00052223',
      name: 'DENVER WATER DEPT, CO US',
      distanceMiles: 2,
      lastFrost: '05/04',
      firstFrost: '10/06',
    },
  }

  it('round trips a lookup under its own key, apart from the app state', () => {
    const storage = new MemoryStorage()
    expect(saveFrostLookupCache(cache, storage)).toBe(true)
    expect(loadFrostLookupCache(storage)).toEqual(cache)
    expect(FROST_LOOKUP_KEY).toBe('garden-planner:frost-lookup:v1')
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('replaces the earlier lookup', () => {
    const storage = new MemoryStorage()
    saveFrostLookupCache(cache, storage)
    saveFrostLookupCache({ ...cache, zip: '80203' }, storage)
    expect(loadFrostLookupCache(storage)?.zip).toBe('80203')
  })

  it('is undefined when nothing is saved, or there is no storage', () => {
    expect(loadFrostLookupCache(new MemoryStorage())).toBeUndefined()
    expect(loadFrostLookupCache(undefined)).toBeUndefined()
  })

  it('sanitizes on load: corrupt or invalid data is dropped, unknown fields too', () => {
    const storage = new MemoryStorage()
    storage.setItem(FROST_LOOKUP_KEY, '{not json')
    expect(loadFrostLookupCache(storage)).toBeUndefined()
    storage.setItem(FROST_LOOKUP_KEY, JSON.stringify({ ...cache, zip: 'abcde' }))
    expect(loadFrostLookupCache(storage)).toBeUndefined()
    storage.setItem(
      FROST_LOOKUP_KEY,
      JSON.stringify({ ...cache, extra: true, station: { ...cache.station, firstFrost: ' -9999.0' } }),
    )
    const { firstFrost: _, ...noFirst } = cache.station
    expect(loadFrostLookupCache(storage)).toEqual({ ...cache, station: noFirst })
  })

  it('does not throw when storage fails', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    expect(loadFrostLookupCache(broken)).toBeUndefined()
    expect(saveFrostLookupCache(cache, broken)).toBe(false)
    expect(saveFrostLookupCache(cache, undefined)).toBe(false)
  })
})

describe('fertilize settings', () => {
  it('defaults to on, every 2 weeks, for saves from before the setting existed', () => {
    const state = loadState(storageWith({ settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] }))
    expect(state.fertilize).toEqual({ enabled: true, everyWeeks: 2 })
  })

  it('round trips the settings', () => {
    const storage = new MemoryStorage()
    saveState({ ...defaultState(), fertilize: { enabled: false, everyWeeks: 8 } }, storage)
    expect(loadState(storage).fertilize).toEqual({ enabled: false, everyWeeks: 8 })
  })

  it('keeps the interval bounds 1 and 8', () => {
    expect(loadState(storageWith({ fertilize: { enabled: true, everyWeeks: 1 } })).fertilize.everyWeeks).toBe(1)
    expect(loadState(storageWith({ fertilize: { enabled: true, everyWeeks: 8 } })).fertilize.everyWeeks).toBe(8)
  })

  it.each([0, 9, 2.5, -1, '3', null])('replaces an invalid interval %j with the default', (everyWeeks) => {
    const state = loadState(storageWith({ fertilize: { enabled: false, everyWeeks } }))
    expect(state.fertilize).toEqual({ enabled: false, everyWeeks: 2 })
  })

  it('replaces a non-boolean on/off with the default, keeping a valid interval', () => {
    const state = loadState(storageWith({ fertilize: { enabled: 'no', everyWeeks: 4 } }))
    expect(state.fertilize).toEqual({ enabled: true, everyWeeks: 4 })
  })

  it.each([null, 'on', [1, 2], 3])('ignores a non-object %j', (fertilize) => {
    expect(loadState(storageWith({ fertilize })).fertilize).toEqual({ enabled: true, everyWeeks: 2 })
  })

  it('keeps fertilize done keys and drops malformed ones', () => {
    const state = loadState(
      storageWith({
        done: ['garden-fertilize-2027-05-19', 'garden-fertilize-2027-02-30', 'garden-fertilize-2027', 'garden-fertilize-x'],
      }),
    )
    expect(state.done).toEqual(['garden-fertilize-2027-05-19'])
  })

  it('saves only the known fertilize fields', () => {
    const storage = new MemoryStorage()
    const extra = { enabled: true, everyWeeks: 3, colour: 'green' }
    saveState({ ...defaultState(), fertilize: extra }, storage)
    const saved: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')
    expect(saved).toMatchObject({ fertilize: { enabled: true, everyWeeks: 3 } })
    expect(JSON.stringify(saved)).not.toContain('colour')
  })
})

describe('hydroponics', () => {
  it('loads saves from before hydroponics existed with empty units and no plants', () => {
    const state = loadState(storageWith({ settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] }))
    expect(state.hydroponics).toEqual(defaultHydroponics())
    expect(state.selectedPlantIds).toEqual(['tomato'])
  })

  it('round trips slots and plants, notes as typed', () => {
    const storage = new MemoryStorage()
    const slots = emptySlots({ levels: 6, slotsPerLevel: 6 })
    slots[0] = { kind: 'catalog', id: 'lettuce' }
    slots[35] = { kind: 'entry', id: 'p2' }
    const hydroponics: HydroponicsState = {
      units: [
        { id: 'u1', name: 'Low nutrient unit', nutrient: 'low', levels: 6, slotsPerLevel: 6, slots },
        { id: 'u3', name: 'Shelf', nutrient: 'any', levels: 1, slotsPerLevel: 12, slots: emptySlots({ levels: 1, slotsPerLevel: 12 }) },
      ],
      plants: [
        { id: 'p1', name: 'Basil', notes: '' },
        { id: 'p2', name: 'Lemon balm', notes: '  Grew fast\nin spring ' },
      ],
      notes: ' Top off on Sundays.\n',
    }
    expect(saveState({ ...defaultState(), hydroponics }, storage)).toBe(true)
    expect(loadState(storage).hydroponics).toEqual(hydroponics)
  })

  it('sanitizes stored hydroponics without touching the other fields', () => {
    const state = loadState(
      storageWith({
        showCompleted: true,
        hydroponics: {
          units: { low: [{ kind: 'catalog', id: 'nope' }, { kind: 'entry', id: 'p7' }], high: 'x' },
          plants: [{ id: 'p1', name: '' }],
        },
      }),
    )
    expect(state.showCompleted).toBe(true)
    // An older save's units become the two named units, with the bad slots emptied.
    expect(state.hydroponics.units.map((u) => u.name)).toEqual(['Low nutrient unit', 'High nutrient unit'])
    expect(state.hydroponics.units.every((u) => u.slots.every((slot) => slot === null))).toBe(true)
    expect(state.hydroponics.plants).toEqual([])
  })

  it('loads an older two-unit save unchanged and saves it back as a list', () => {
    const low = Array.from({ length: 36 }, (_, i) => (i === 7 ? { kind: 'catalog', id: 'mint' } : null))
    const high = Array.from({ length: 36 }, (_, i) => (i === 0 ? { kind: 'catalog', id: 'tomato' } : null))
    const storage = storageWith({ hydroponics: { units: { low, high }, plants: [], notes: 'Hi' } })
    const state = loadState(storage)
    expect(state.hydroponics.units.map((u) => [u.id, u.name, u.nutrient, u.levels, u.slotsPerLevel])).toEqual([
      ['u1', 'Low nutrient unit', 'low', 6, 6],
      ['u2', 'High nutrient unit', 'high', 6, 6],
    ])
    expect(state.hydroponics.units[0].slots).toEqual(low)
    expect(state.hydroponics.units[1].slots).toEqual(high)
    expect(saveState(state, storage)).toBe(true)
    expect(loadState(storage)).toEqual(state)
  })

  it('loads a hydroponics save from before general notes existed with empty notes', () => {
    const state = loadState(
      storageWith({
        hydroponics: { units: { low: [{ kind: 'catalog', id: 'kale' }] }, plants: [{ id: 'p1', name: 'Shiso', notes: 'A' }] },
      }),
    )
    expect(state.hydroponics.notes).toBe('')
    expect(state.hydroponics.units[0].slots[0]).toEqual({ kind: 'catalog', id: 'kale' })
    expect(state.hydroponics.plants).toEqual([{ id: 'p1', name: 'Shiso', notes: 'A' }])
  })

  it.each([42, null, ['x']])('replaces non-string general notes %j with empty', (notes) => {
    expect(loadState(storageWith({ hydroponics: { notes } })).hydroponics.notes).toBe('')
  })

  it('caps general notes at MAX_NOTE_LENGTH characters', () => {
    const notes = 'x'.repeat(MAX_NOTE_LENGTH + 10)
    expect(loadState(storageWith({ hydroponics: { notes } })).hydroponics.notes).toHaveLength(MAX_NOTE_LENGTH)
  })

  it.each([null, 'x', [1], 3])('ignores a non-object %j', (hydroponics) => {
    expect(loadState(storageWith({ hydroponics })).hydroponics).toEqual(defaultHydroponics())
  })

  it('saves only the known hydroponics fields', () => {
    const storage = new MemoryStorage()
    const extra = { ...defaultHydroponics(), colour: 'green' }
    saveState({ ...defaultState(), hydroponics: extra }, storage)
    expect(storage.getItem(STORAGE_KEY)).not.toContain('colour')
  })
})

describe('perennialIds', () => {
  it('loads an older save without the field as no perennials', () => {
    const state = loadState(storageWith({ selectedPlantIds: ['tomato'] }))
    expect(state.perennialIds).toEqual([])
    expect(state.selectedPlantIds).toEqual(['tomato'])
  })

  it('drops unknown ids, plant ids, non-strings and duplicates', () => {
    const state = loadState(
      storageWith({
        perennialIds: ['perennial-lilac', 'perennial-kudzu', 'tomato', 'lilac', 7, null, 'perennial-iris', 'perennial-lilac'],
      }),
    )
    expect(state.perennialIds).toEqual(['perennial-lilac', 'perennial-iris'])
  })

  it('uses none when the field is not an array', () => {
    expect(loadState(storageWith({ perennialIds: 'perennial-lilac' })).perennialIds).toEqual([])
  })

  it('keeps done marks for care tasks and drops malformed ones', () => {
    const state = loadState(
      storageWith({
        done: [
          'perennial-lilac-prune-2027',
          'perennial-iris-divide-2028',
          'perennial-lilac-weed-2027',
          'perennial-lilac-prune-27',
          'lilac-prune-2027',
        ],
      }),
    )
    expect(state.done).toEqual(['perennial-lilac-prune-2027', 'perennial-iris-divide-2028'])
  })
})

describe('Jerusalem artichoke, moved from the plants to the perennials', () => {
  const NOTE = { worked: 'Huge crop', change: 'Dig more in fall' }

  it('turns a saved plant pick into the perennial, keeping the other picks', () => {
    const state = loadState(
      storageWith({
        selectedPlantIds: ['tomato', 'jerusalem-artichoke', 'pea'],
        perennialIds: ['perennial-lilac'],
      }),
    )
    expect(state.selectedPlantIds).toEqual(['tomato', 'pea'])
    expect(state.fallCropPlantIds).toEqual([])
    expect(state.perennialIds).toEqual(['perennial-lilac', 'perennial-jerusalem-artichoke'])
  })

  it('adds the perennial once, even if it is already chosen', () => {
    const state = loadState(
      storageWith({
        selectedPlantIds: ['jerusalem-artichoke'],
        fallCropPlantIds: ['jerusalem-artichoke'],
        perennialIds: ['perennial-jerusalem-artichoke'],
      }),
    )
    expect(state.selectedPlantIds).toEqual([])
    expect(state.fallCropPlantIds).toEqual([])
    expect(state.perennialIds).toEqual(['perennial-jerusalem-artichoke'])
  })

  it('does not add the perennial to saves that never chose it', () => {
    expect(loadState(storageWith({ selectedPlantIds: ['tomato'] })).perennialIds).toEqual([])
  })

  it('moves its notes to the perennial in every year, and keeps them after saving', () => {
    const storage = storageWith({
      selectedPlantIds: ['jerusalem-artichoke'],
      notes: {
        '2025': { general: 'Dry', plants: { 'jerusalem-artichoke': NOTE, tomato: NOTE } },
        '2026': { general: '', plants: { 'jerusalem-artichoke': NOTE } },
      },
    })
    const state = loadState(storage)
    expect(state.notes).toEqual({
      '2025': { general: 'Dry', plants: { tomato: NOTE, 'perennial-jerusalem-artichoke': NOTE } },
      '2026': { general: '', plants: { 'perennial-jerusalem-artichoke': NOTE } },
    })
    saveState(state, storage)
    expect(loadState(storage)).toEqual(state)
  })

  it('leaves its old done marks alone (they match no care task)', () => {
    const state = loadState(
      storageWith({ selectedPlantIds: ['jerusalem-artichoke'], done: ['jerusalem-artichoke-directSow-2026'] }),
    )
    expect(state.done).toEqual(['jerusalem-artichoke-directSow-2026'])
  })
})

describe('customPerennials', () => {
  const ROSE = {
    id: 'perennial-custom-rose',
    name: 'Rose',
    notes: 'Feed in spring.',
    care: [{ action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 } }],
  }

  it('loads an older save without the field as none, and drops choices of unknown ones', () => {
    const state = loadState(storageWith({ perennialIds: ['perennial-custom-rose', 'perennial-lilac'] }))
    expect(state.customPerennials).toEqual([])
    expect(state.perennialIds).toEqual(['perennial-lilac'])
  })

  it('keeps choices of the user’s own perennials, and drops bad entries without crashing', () => {
    const state = loadState(
      storageWith({
        customPerennials: [ROSE, { ...ROSE, id: 'perennial-custom-bad', care: [] }, 'junk', null],
        perennialIds: ['perennial-custom-rose', 'perennial-custom-bad'],
      }),
    )
    expect(state.customPerennials).toEqual([ROSE])
    expect(state.perennialIds).toEqual(['perennial-custom-rose'])
  })

  it('uses none when the field is not an array', () => {
    expect(loadState(storageWith({ customPerennials: ROSE })).customPerennials).toEqual([])
  })
})
