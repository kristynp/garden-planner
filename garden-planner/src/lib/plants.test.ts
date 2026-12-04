import { describe, expect, it } from 'vitest'
import { PLANTS, type WeekRange } from './plants'

const FALL_PLANTED_IDS = new Set(['foxtail-lily', 'garlic', 'tulip'])

describe('PLANTS catalog', () => {
  it('has unique ids', () => {
    const ids = PLANTS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(PLANTS.map((p) => [p.id, p] as const))('%s is well formed', (_id, plant) => {
    expect(plant.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(plant.name.trim()).not.toBe('')

    const ranges: [string, WeekRange | undefined][] = [
      ['startIndoors', plant.startIndoors],
      ['transplant', plant.transplant],
      ['directSow', plant.directSow],
      ['fallPlant', plant.fallPlant],
    ]
    const present = ranges.filter(([, r]) => r !== undefined)
    expect(present.length).toBeGreaterThan(0)
    for (const [, range] of present) {
      expect(Number.isInteger(range!.from)).toBe(true)
      expect(Number.isInteger(range!.to)).toBe(true)
      expect(range!.from).toBeLessThanOrEqual(range!.to)
    }

    // Seeds started indoors need somewhere to go.
    if (plant.startIndoors) expect(plant.transplant).toBeDefined()
  })

  it('only uses fallPlant where expected', () => {
    const withFall = PLANTS.filter((p) => p.fallPlant).map((p) => p.id)
    expect(new Set(withFall)).toEqual(FALL_PLANTED_IDS)
  })

  it('lists plants in alphabetical order by name', () => {
    const names = PLANTS.map((p) => p.name)
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    expect(names).toEqual(sorted)
  })

  it('includes the starter plants', () => {
    expect(PLANTS.map((p) => p.id).sort()).toEqual(
      [
        'tomato',
        'pepper',
        'eggplant',
        'lettuce',
        'broccoli',
        'cucumber',
        'zucchini',
        'bush-bean',
        'pea',
        'carrot',
        'spinach',
        'broad-bean',
        'bok-choy',
        'basil',
        'pumpkin',
        'cantaloupe',
        'luffa-gourd',
        'bottle-gourd',
        'ornamental-gourd',
        'garlic',
        'onion',
        'foxtail-lily',
        'tulip',
        'shasta-daisy',
      ].sort(),
    )
  })
})
