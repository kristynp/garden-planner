import { describe, expect, it } from 'vitest'
import {
  ecToPpm,
  formatRange,
  groupHydroPlantsByUnit,
  HYDRO_PLANTS,
  HYDRO_UNITS,
  ppmRange,
  type HydroPlant,
} from './hydroPlants'

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' })

function plant(id: string, unit: HydroPlant['unit'], name = id): HydroPlant {
  return { id, name, unit, ec: { from: 1, to: 2 }, ph: { from: 5.5, to: 6.5 } }
}

describe('HYDRO_PLANTS catalog', () => {
  it('has unique ids', () => {
    const ids = HYDRO_PLANTS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(HYDRO_PLANTS.map((p) => [p.id, p] as const))('%s is well formed', (_id, p) => {
    expect(p.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(p.name.trim()).not.toBe('')
    expect(HYDRO_UNITS).toContain(p.unit)
    expect(p.ec.from).toBeLessThanOrEqual(p.ec.to)
    expect(p.ec.from).toBeGreaterThanOrEqual(0.2)
    expect(p.ec.to).toBeLessThanOrEqual(5)
    expect(p.ph.from).toBeLessThanOrEqual(p.ph.to)
    expect(p.ph.from).toBeGreaterThanOrEqual(4)
    expect(p.ph.to).toBeLessThanOrEqual(8)
  })

  it('lists plants grouped by unit, low first, in alphabetical order within each unit', () => {
    const unitOrder = HYDRO_PLANTS.map((p) => HYDRO_UNITS.indexOf(p.unit))
    expect(unitOrder).toEqual([...unitOrder].sort((a, b) => a - b))
    for (const unit of HYDRO_UNITS) {
      const names = HYDRO_PLANTS.filter((p) => p.unit === unit).map((p) => p.name)
      expect(names.length).toBeGreaterThan(0)
      expect(names).toEqual([...names].sort(byName))
    }
  })
})

// Every row pinned to the authored content, so a typo in the catalog can't slip through.
const EXPECTED_ROWS: readonly [id: string, unit: string, ec: [number, number], ph: [number, number]][] = [
  ['arugula', 'low', [0.8, 1.2], [6.0, 6.5]],
  ['basil', 'low', [1.0, 1.6], [5.5, 6.5]],
  ['bok-choy', 'low', [1.2, 1.8], [6.0, 7.0]],
  ['chives', 'low', [1.2, 1.8], [6.0, 6.5]],
  ['cilantro', 'low', [1.0, 1.6], [6.0, 6.5]],
  ['dill', 'low', [1.0, 1.6], [5.5, 6.5]],
  ['kale', 'low', [1.2, 1.8], [5.5, 6.5]],
  ['lettuce', 'low', [0.8, 1.2], [5.5, 6.5]],
  ['mint', 'low', [1.2, 1.8], [5.5, 6.5]],
  ['oregano', 'low', [1.0, 1.6], [6.0, 7.0]],
  ['parsley', 'low', [1.0, 1.6], [5.5, 6.5]],
  ['pea', 'low', [0.8, 1.8], [6.0, 7.0]],
  ['spinach', 'low', [1.2, 1.8], [6.0, 7.0]],
  ['thyme', 'low', [1.0, 1.6], [5.5, 7.0]],
  ['cucumber', 'high', [1.7, 2.5], [5.5, 6.0]],
  ['eggplant', 'high', [2.0, 3.0], [5.5, 6.5]],
  ['kohlrabi', 'high', [1.8, 2.5], [6.0, 7.0]],
  ['pepper', 'high', [1.8, 2.8], [5.5, 6.5]],
  ['strawberry', 'high', [1.5, 2.2], [5.5, 6.2]],
  ['swiss-chard', 'high', [1.8, 2.3], [6.0, 6.5]],
  ['tomato', 'high', [2.0, 3.5], [5.5, 6.5]],
]

describe('HYDRO_PLANTS values', () => {
  it('has exactly the expected plants, in order', () => {
    expect(HYDRO_PLANTS.map((p) => p.id)).toEqual(EXPECTED_ROWS.map(([id]) => id))
  })

  it.each(EXPECTED_ROWS)('%s: unit %s, EC %j, pH %j', (id, unit, ec, ph) => {
    const plant = HYDRO_PLANTS.find((p) => p.id === id)
    expect(plant).toMatchObject({ unit, ec: { from: ec[0], to: ec[1] }, ph: { from: ph[0], to: ph[1] } })
  })
})

describe('ecToPpm', () => {
  it('multiplies by the scale', () => {
    expect(ecToPpm(0.8, 500)).toBe(400)
    expect(ecToPpm(1.2, 500)).toBe(600)
    expect(ecToPpm(0.8, 700)).toBe(560)
    expect(ecToPpm(1.2, 700)).toBe(840)
    expect(ecToPpm(3.5, 700)).toBe(2450)
    expect(ecToPpm(0, 500)).toBe(0)
  })

  it('rounds to the nearest 10, halves up', () => {
    expect(ecToPpm(1.23, 500)).toBe(620) // 615
    expect(ecToPpm(1.22, 500)).toBe(610) // 610
    expect(ecToPpm(1.21, 700)).toBe(850) // 847
    expect(ecToPpm(1.15, 700)).toBe(810) // 805
    expect(ecToPpm(0.01, 500)).toBe(10) // 5
    expect(ecToPpm(0.004, 500)).toBe(0) // 2
  })

  it('is not thrown off by floating-point noise', () => {
    // 1.1 × 700 is 770.0000000000001 and 0.7 × 700 is 489.99999999999994 in floating point.
    expect(ecToPpm(1.1, 700)).toBe(770)
    expect(ecToPpm(0.7, 700)).toBe(490)
    expect(ecToPpm(1.7, 700)).toBe(1190)
    expect(ecToPpm(2.3, 700)).toBe(1610)
  })
})

describe('ppmRange', () => {
  it('converts both ends', () => {
    expect(ppmRange({ from: 0.8, to: 1.2 }, 500)).toEqual({ from: 400, to: 600 })
    expect(ppmRange({ from: 0.8, to: 1.2 }, 700)).toEqual({ from: 560, to: 840 })
    expect(ppmRange({ from: 2.0, to: 3.5 }, 500)).toEqual({ from: 1000, to: 1750 })
    expect(ppmRange({ from: 2.0, to: 3.5 }, 700)).toEqual({ from: 1400, to: 2450 })
  })
})

describe('formatRange', () => {
  it('joins the ends with an en dash and no spaces', () => {
    expect(formatRange({ from: 0.8, to: 1.2 }, 1)).toBe('0.8–1.2')
    expect(formatRange({ from: 400, to: 600 }, 0)).toBe('400–600')
  })

  it('keeps a trailing zero to the given decimals', () => {
    expect(formatRange({ from: 6, to: 7 }, 1)).toBe('6.0–7.0')
    expect(formatRange({ from: 5.5, to: 6.5 }, 1)).toBe('5.5–6.5')
  })

  it('shows one value when both ends are the same', () => {
    expect(formatRange({ from: 6.5, to: 6.5 }, 1)).toBe('6.5')
    expect(formatRange({ from: 600, to: 600 }, 0)).toBe('600')
  })
})

describe('groupHydroPlantsByUnit', () => {
  it('puts the low unit first and sorts each unit by name', () => {
    const groups = groupHydroPlantsByUnit([
      plant('t', 'high', 'Tomato'),
      plant('m', 'low', 'mint'),
      plant('c', 'high', 'Cucumber'),
      plant('a', 'low', 'Arugula'),
    ])
    expect(groups.map((g) => [g.unit, g.plants.map((p) => p.id)])).toEqual([
      ['low', ['a', 'm']],
      ['high', ['c', 't']],
    ])
  })

  it('leaves out units with no plants', () => {
    expect(groupHydroPlantsByUnit([plant('t', 'high')]).map((g) => g.unit)).toEqual(['high'])
    expect(groupHydroPlantsByUnit([])).toEqual([])
  })

  it('does not change the list passed in', () => {
    const list = [plant('b', 'low', 'B'), plant('a', 'low', 'A')]
    groupHydroPlantsByUnit(list)
    expect(list.map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('groups the whole catalog with every plant once', () => {
    const groups = groupHydroPlantsByUnit(HYDRO_PLANTS)
    expect(groups.map((g) => g.unit)).toEqual(['low', 'high'])
    expect(groups.flatMap((g) => g.plants)).toEqual(HYDRO_PLANTS)
  })
})
