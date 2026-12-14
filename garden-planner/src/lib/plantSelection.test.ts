import { describe, expect, it } from 'vitest'
import { PLANTS, type Plant } from './plants'
import {
  clearSelection,
  fallOption,
  gardenPlantIds,
  hasSpringPlanting,
  isChosen,
  selectAllMain,
  setChosen,
  springOption,
  type PlantSelection,
} from './plantSelection'

function plant(id: string): Plant {
  const found = PLANTS.find((p) => p.id === id)
  if (!found) throw new Error(`no plant ${id}`)
  return found
}

const EMPTY: PlantSelection = { selectedPlantIds: [], fallCropPlantIds: [] }

describe('springOption and fallOption', () => {
  it('gives a spring-only plant just a Spring checkbox', () => {
    expect(springOption(plant('tomato'))).toBe('main')
    expect(fallOption(plant('tomato'))).toBeUndefined()
  })

  it('gives a plant with a fall crop both, mapped to separate lists', () => {
    expect(springOption(plant('lettuce'))).toBe('main')
    expect(fallOption(plant('lettuce'))).toBe('fallCrop')
  })

  it('gives a fall-only plant just a Fall checkbox, mapped to its main planting', () => {
    for (const id of ['garlic', 'tulip', 'foxtail-lily']) {
      expect(springOption(plant(id))).toBeUndefined()
      expect(fallOption(plant(id))).toBe('main')
    }
  })

  it('offers every catalog plant at least one checkbox, never two on the same list', () => {
    for (const p of PLANTS) {
      const options = [springOption(p), fallOption(p)].filter((o) => o !== undefined)
      expect(options.length, p.id).toBeGreaterThan(0)
      expect(new Set(options).size, p.id).toBe(options.length)
    }
  })

  it('treats a spring plant with an empty fall crop as spring only', () => {
    const p: Plant = { id: 'x', name: 'X', feeding: 'light', directSow: { from: 0, to: 1 }, fallCrop: {} }
    expect(hasSpringPlanting(p)).toBe(true)
    expect(fallOption(p)).toBeUndefined()
  })
})

describe('gardenPlantIds', () => {
  it('is the union of both lists, in catalog order, without duplicates', () => {
    const selection = {
      selectedPlantIds: ['tomato', 'lettuce', 'garlic'],
      fallCropPlantIds: ['spinach', 'lettuce'],
    }
    expect(gardenPlantIds(selection)).toEqual(['garlic', 'lettuce', 'spinach', 'tomato'])
  })

  it('includes a plant chosen for fall only', () => {
    expect(gardenPlantIds({ selectedPlantIds: [], fallCropPlantIds: ['lettuce'] })).toEqual([
      'lettuce',
    ])
  })

  it('ignores unknown ids and fall crop opt-ins for plants without one', () => {
    expect(
      gardenPlantIds({ selectedPlantIds: ['kudzu'], fallCropPlantIds: ['tomato', 'kudzu'] }),
    ).toEqual([])
  })
})

describe('setChosen and isChosen', () => {
  it('adds to and removes from one list, leaving the other alone', () => {
    let s = setChosen(EMPTY, 'fallCrop', 'lettuce', true)
    expect(s).toEqual({ selectedPlantIds: [], fallCropPlantIds: ['lettuce'] })
    expect(isChosen(s, 'fallCrop', 'lettuce')).toBe(true)
    expect(isChosen(s, 'main', 'lettuce')).toBe(false)

    s = setChosen(s, 'main', 'lettuce', true)
    expect(s).toEqual({ selectedPlantIds: ['lettuce'], fallCropPlantIds: ['lettuce'] })

    s = setChosen(s, 'main', 'lettuce', false)
    expect(s).toEqual({ selectedPlantIds: [], fallCropPlantIds: ['lettuce'] })
  })

  it('never adds a duplicate', () => {
    const s = setChosen({ ...EMPTY, selectedPlantIds: ['pea'] }, 'main', 'pea', true)
    expect(s.selectedPlantIds).toEqual(['pea'])
  })

  it('keeps the rest of a larger state', () => {
    const state = { ...EMPTY, view: 'week' as const }
    expect(setChosen(state, 'main', 'pea', true).view).toBe('week')
  })
})

describe('selectAllMain and clearSelection', () => {
  it('select all ticks every main planting and leaves fall crops as they are', () => {
    const s = selectAllMain({ selectedPlantIds: ['pea'], fallCropPlantIds: ['lettuce'] })
    expect(s.selectedPlantIds).toEqual(PLANTS.map((p) => p.id))
    expect(s.fallCropPlantIds).toEqual(['lettuce'])
  })

  it('clear unticks everything, fall crops included', () => {
    const s = clearSelection({ selectedPlantIds: ['pea'], fallCropPlantIds: ['lettuce'] })
    expect(s).toEqual(EMPTY)
  })
})
