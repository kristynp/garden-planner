import { describe, expect, it } from 'vitest'
import { MAX_SAFETY_BUFFER_DAYS } from './schedule'
import {
  defaultState,
  loadState,
  saveState,
  STORAGE_KEY,
  type AppState,
  type StorageLike,
} from './storage'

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

const DEFAULTS: AppState = { settings: { safetyBufferDays: 14 }, selectedPlantIds: [] }

describe('defaultState', () => {
  it('has a 14-day buffer and nothing selected', () => {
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
      settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07', safetyBufferDays: 7 },
      selectedPlantIds: ['tomato', 'garlic'],
    }
    expect(saveState(state, storage)).toBe(true)
    expect(loadState(storage)).toEqual(state)
  })

  it('round trips a state with no frost dates and a zero buffer', () => {
    const storage = new MemoryStorage()
    const state: AppState = { settings: { safetyBufferDays: 0 }, selectedPlantIds: [] }
    saveState(state, storage)
    expect(loadState(storage)).toEqual(state)
  })

  it('round trips a leap day', () => {
    const storage = new MemoryStorage()
    const state: AppState = {
      settings: { lastFrost: '2028-02-29', safetyBufferDays: 14 },
      selectedPlantIds: [],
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
    const state = loadState(storageWith({ settings: { lastFrost, safetyBufferDays: 7 } }))
    expect(state.settings).toEqual({ safetyBufferDays: 7 })
  })

  it('drops an invalid first frost but keeps a valid last frost', () => {
    const state = loadState(
      storageWith({ settings: { lastFrost: '2027-05-05', firstFrost: '2027-13-01' } }),
    )
    expect(state.settings).toEqual({ lastFrost: '2027-05-05', safetyBufferDays: 14 })
  })

  it.each([-1, 1.5, '14', null, Number.NaN, MAX_SAFETY_BUFFER_DAYS + 1, 1000])(
    'uses the default buffer for an invalid value %j',
    (safetyBufferDays) => {
      const state = loadState(
        storageWith({ settings: { lastFrost: '2027-05-05', safetyBufferDays } }),
      )
      expect(state.settings).toEqual({ lastFrost: '2027-05-05', safetyBufferDays: 14 })
    },
  )

  it('keeps a buffer at the maximum', () => {
    const state = loadState(storageWith({ settings: { safetyBufferDays: MAX_SAFETY_BUFFER_DAYS } }))
    expect(state.settings.safetyBufferDays).toBe(MAX_SAFETY_BUFFER_DAYS)
  })

  it('drops unknown, non-string and duplicate plant ids, keeping known ones in order', () => {
    const state = loadState(
      storageWith({ selectedPlantIds: ['garlic', 'kudzu', 7, null, 'tomato', 'garlic'] }),
    )
    expect(state.selectedPlantIds).toEqual(['garlic', 'tomato'])
  })

  it('uses an empty selection when selectedPlantIds is not an array', () => {
    const state = loadState(
      storageWith({ settings: { safetyBufferDays: 3 }, selectedPlantIds: { tomato: true } }),
    )
    expect(state).toEqual({ settings: { safetyBufferDays: 3 }, selectedPlantIds: [] })
  })
})
