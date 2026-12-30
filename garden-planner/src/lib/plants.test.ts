import { describe, expect, it } from 'vitest'
import { hasFallCrop, PLANTS, type Plant, type WeekRange } from './plants'

const FALL_PLANTED_IDS = new Set(['foxtail-lily', 'garlic', 'hyacinth', 'tulip'])
const FALL_CROP_IDS = new Set([
  'bok-choy',
  'broccoli',
  'bush-bean',
  'carrot',
  'kohlrabi',
  'lettuce',
  'pea',
  'spinach',
])

function expectWellFormed(range: WeekRange) {
  expect(Number.isInteger(range.from)).toBe(true)
  expect(Number.isInteger(range.to)).toBe(true)
  expect(range.from).toBeLessThanOrEqual(range.to)
}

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
    for (const [, range] of present) expectWellFormed(range!)

    // Seeds started indoors need somewhere to go.
    if (plant.startIndoors) expect(plant.transplant).toBeDefined()

    if (plant.fallCrop) {
      const { startIndoors, transplant, directSow } = plant.fallCrop
      const fallRanges = [startIndoors, transplant, directSow].filter((r) => r !== undefined)
      expect(fallRanges.length).toBeGreaterThan(0)
      for (const range of fallRanges) {
        expectWellFormed(range)
        // A fall crop is counted back from the first frost, so it is planted before it.
        expect(range.to).toBeLessThanOrEqual(0)
      }
      if (startIndoors) {
        expect(transplant).toBeDefined()
        expect(startIndoors.to).toBeLessThan(transplant!.from)
      }
    }
  })

  // Each plant's Spring and Fall checkboxes map to separate lists (see plantSelection),
  // which needs a fall-planted plant to have no spring steps and no fall crop.
  it('keeps fall-planted plants apart from spring plants and fall crops', () => {
    for (const p of PLANTS.filter((p) => p.fallPlant)) {
      expect(p.startIndoors ?? p.transplant ?? p.directSow, p.id).toBeUndefined()
      expect(p.fallCrop, p.id).toBeUndefined()
    }
  })

  it('offers a fall crop for exactly the expected plants', () => {
    const withFallCrop = PLANTS.filter((p) => p.fallCrop).map((p) => p.id)
    expect(new Set(withFallCrop)).toEqual(FALL_CROP_IDS)
    expect(new Set(PLANTS.filter(hasFallCrop).map((p) => p.id))).toEqual(FALL_CROP_IDS)
  })

  it('uses the agreed fall-crop week ranges', () => {
    const crops = Object.fromEntries(
      PLANTS.filter((p) => p.fallCrop).map((p) => [p.id, p.fallCrop]),
    )
    expect(crops).toEqual({
      'bok-choy': { directSow: { from: -8, to: -6 } },
      broccoli: { startIndoors: { from: -16, to: -14 }, transplant: { from: -12, to: -10 } },
      'bush-bean': { directSow: { from: -12, to: -10 } },
      carrot: { directSow: { from: -12, to: -10 } },
      kohlrabi: { directSow: { from: -10, to: -8 } },
      lettuce: { directSow: { from: -8, to: -6 } },
      pea: { directSow: { from: -12, to: -10 } },
      spinach: { directSow: { from: -6, to: -4 } },
    })
  })

  it('only uses fallPlant where expected', () => {
    const withFall = PLANTS.filter((p) => p.fallPlant).map((p) => p.id)
    expect(new Set(withFall)).toEqual(FALL_PLANTED_IDS)
  })

  it('hasFallCrop needs at least one fall-crop range', () => {
    const base: Plant = { id: 'x', name: 'X', feeding: 'light', directSow: { from: 0, to: 1 } }
    expect(hasFallCrop(base)).toBe(false)
    expect(hasFallCrop({ ...base, fallCrop: {} })).toBe(false)
    expect(hasFallCrop({ ...base, fallCrop: { directSow: { from: -6, to: -4 } } })).toBe(true)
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
        'kohlrabi',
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
        'hyacinth',
        'jerusalem-artichoke',
        'tulip',
        'shasta-daisy',
        'winter-savory',
      ].sort(),
    )
  })
})

describe('feeding levels', () => {
  it('match the chosen heavy, moderate and light feeders', () => {
    const byLevel = (level: string) =>
      PLANTS.filter((p) => p.feeding === level)
        .map((p) => p.id)
        .sort()
    expect(byLevel('heavy')).toEqual(
      [
        'tomato',
        'pepper',
        'eggplant',
        'cucumber',
        'zucchini',
        'pumpkin',
        'cantaloupe',
        'bottle-gourd',
        'luffa-gourd',
        'ornamental-gourd',
        'broccoli',
        'onion',
        'garlic',
      ].sort(),
    )
    expect(byLevel('moderate')).toEqual(['basil', 'bok-choy', 'kohlrabi', 'lettuce', 'spinach'])
    expect(byLevel('light')).toEqual(
      [
        'bush-bean',
        'broad-bean',
        'pea',
        'carrot',
        'shasta-daisy',
        'tulip',
        'hyacinth',
        'foxtail-lily',
        'jerusalem-artichoke',
        'winter-savory',
      ].sort(),
    )
  })
})
