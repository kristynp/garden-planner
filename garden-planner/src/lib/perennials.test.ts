import { describe, expect, it } from 'vitest'
import { CUSTOM_PLANT_ID_PREFIX } from './customPlants'
import {
  CARE_ACTION_LABELS,
  CARE_ACTIONS,
  careEventTitle,
  careTaskText,
  careTaskTitle,
  careTitleDetail,
  careWeeksText,
  PERENNIAL_ID_PREFIX,
  PERENNIALS,
  setPerennialChosen,
  type CareAction,
  type CareTask,
} from './perennials'
import { BUILT_IN_CATALOG, chosenPerennials as chosenIn, findPerennial as findIn } from './catalog'
import { PLANTS } from './plants'

const findPerennial = (id: string) => findIn(BUILT_IN_CATALOG, id)
const chosenPerennials = (ids: readonly string[]) => chosenIn(BUILT_IN_CATALOG, ids)

describe('PERENNIALS catalog', () => {
  it('is in alphabetical order by name', () => {
    const names = PERENNIALS.map((p) => p.name)
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    expect(names).toEqual(sorted)
  })

  it('has unique ids and names', () => {
    const ids = PERENNIALS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    const names = PERENNIALS.map((p) => p.name.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
  })

  it('never clashes with a vegetable or custom plant id', () => {
    const plantIds = new Set(PLANTS.map((p) => p.id))
    for (const perennial of PERENNIALS) {
      expect(plantIds.has(perennial.id), perennial.id).toBe(false)
      expect(perennial.id.startsWith(CUSTOM_PLANT_ID_PREFIX), perennial.id).toBe(false)
    }
    for (const plant of PLANTS) {
      expect(plant.id.startsWith(PERENNIAL_ID_PREFIX), plant.id).toBe(false)
    }
    expect(PERENNIAL_ID_PREFIX).not.toBe(CUSTOM_PLANT_ID_PREFIX)
  })

  it('lists every care action once in CARE_ACTIONS, each with a label', () => {
    expect([...CARE_ACTIONS].sort()).toEqual(Object.keys(CARE_ACTION_LABELS).sort())
    expect(new Set(CARE_ACTIONS).size).toBe(CARE_ACTIONS.length)
  })

  it('uses every care action, so the set stays minimal', () => {
    const used = new Set(PERENNIALS.flatMap((p) => p.care.map((t) => t.action)))
    expect([...used].sort()).toEqual(Object.keys(CARE_ACTION_LABELS).sort())
  })

  it.each(PERENNIALS.map((p) => [p.id, p] as const))('%s is well formed', (_id, perennial) => {
    expect(perennial.id).toMatch(/^perennial-[a-z]+(-[a-z]+)*$/)
    expect(perennial.name.trim()).not.toBe('')
    expect(perennial.name).toBe(perennial.name.trim())
    expect(perennial.notes.trim()).not.toBe('')

    // A few tasks that matter, not a full calendar.
    expect(perennial.care.length).toBeGreaterThanOrEqual(1)
    expect(perennial.care.length).toBeLessThanOrEqual(4)
    // One task per action, so each task's done key is unique.
    const actions = perennial.care.map((t) => t.action)
    expect(new Set(actions).size).toBe(actions.length)

    for (const task of perennial.care) {
      expect(Object.keys(CARE_ACTION_LABELS)).toContain(task.action)
      expect(['lastFrost', 'firstFrost']).toContain(task.relativeTo)
      expect(Number.isInteger(task.weeks.from)).toBe(true)
      expect(Number.isInteger(task.weeks.to)).toBe(true)
      expect(task.weeks.from).toBeLessThanOrEqual(task.weeks.to)
      // Within half a year of the frost date, so a task stays in its season.
      expect(Math.abs(task.weeks.from)).toBeLessThanOrEqual(26)
      expect(Math.abs(task.weeks.to)).toBeLessThanOrEqual(26)
      if (task.everyYears !== undefined) {
        expect(Number.isInteger(task.everyYears.from)).toBe(true)
        expect(Number.isInteger(task.everyYears.to)).toBe(true)
        expect(task.everyYears.from).toBeGreaterThanOrEqual(2)
        expect(task.everyYears.from).toBeLessThanOrEqual(task.everyYears.to)
      }
      if (task.detail !== undefined) {
        expect(typeof task.detail).toBe('string')
        expect(task.detail.trim()).not.toBe('')
        expect(task.detail).toBe(task.detail.trim())
        // Short: the detail is shown with the action on every task.
        expect(task.detail.length).toBeLessThanOrEqual(45)
      }
    }
  })

  it('has the user’s plants', () => {
    expect(PERENNIALS.map((p) => p.name)).toEqual([
      'Apple tree',
      'Blue grama grass',
      'Chicago Hardy fig',
      'Coral bells (Heuchera)',
      'Daylily',
      'Dwarf mugo pine',
      'Foxtail lily (Eremurus)',
      'Giant allium (ornamental onion)',
      'Hosta',
      'Ice plant (hardy, Delosperma)',
      'Iris (bearded)',
      'Jerusalem artichoke (sunchoke)',
      'Jupiter’s beard (Centranthus)',
      'Lilac',
      'Mexican feather grass',
      'Mock bearberry manzanita',
      'Perennial sunflower',
      'Potentilla (shrubby cinquefoil)',
      'Sand cherry',
      'Stonecrop (sedum)',
      'Torch lily (Kniphofia)',
      'Yarrow',
    ])
  })

  it('prunes lilac right after flowering, never before last frost', () => {
    const [prune] = findPerennial('perennial-lilac')!.care
    expect(prune).toMatchObject({ action: 'prune', relativeTo: 'lastFrost' })
    expect(prune.weeks.from).toBeGreaterThan(0)
    expect(prune.detail).toMatch(/after flowering/)
  })

  it('cuts back iris and allium leaves only once they yellow', () => {
    const cutBack = (id: string) => findPerennial(id)!.care.find((t) => t.action === 'cutBack')
    expect(cutBack('perennial-iris')?.detail).toMatch(/yellow/)
    expect(cutBack('perennial-giant-allium')?.detail).toMatch(/yellow/)
  })
})

describe('findPerennial', () => {
  it('finds perennials by exact id only', () => {
    expect(findPerennial('perennial-lilac')?.name).toBe('Lilac')
    expect(findPerennial('lilac')).toBeUndefined()
    expect(findPerennial('foxtail-lily')).toBeUndefined()
    expect(findPerennial('')).toBeUndefined()
  })
})

describe('chosenPerennials', () => {
  it('lists chosen perennials in catalog order, ignoring unknown ids and duplicates', () => {
    const chosen = chosenPerennials(['perennial-lilac', 'tomato', 'perennial-iris', 'perennial-lilac'])
    expect(chosen.map((p) => p.id)).toEqual(['perennial-iris', 'perennial-lilac'])
    expect(chosenPerennials([])).toEqual([])
  })
})

describe('setPerennialChosen', () => {
  it('adds once and removes, without changing the input', () => {
    const state = { perennialIds: ['perennial-lilac'], other: 1 }
    const added = setPerennialChosen(state, 'perennial-iris', true)
    expect(added).toEqual({ perennialIds: ['perennial-lilac', 'perennial-iris'], other: 1 })
    expect(setPerennialChosen(added, 'perennial-iris', true).perennialIds).toEqual([
      'perennial-lilac',
      'perennial-iris',
    ])
    expect(setPerennialChosen(added, 'perennial-lilac', false).perennialIds).toEqual(['perennial-iris'])
    expect(state.perennialIds).toEqual(['perennial-lilac'])
  })
})

function task(fields: Partial<CareTask> & { action: CareAction }): CareTask {
  return { relativeTo: 'lastFrost', weeks: { from: -4, to: -2 }, ...fields }
}

describe('careTaskTitle', () => {
  it('is the action alone, or with its detail and how often', () => {
    expect(careTaskTitle(task({ action: 'water' }))).toBe('Water')
    expect(careTaskTitle(task({ action: 'prune', detail: 'right after flowering' }))).toBe(
      'Prune (right after flowering)',
    )
    expect(
      careTaskTitle(task({ action: 'divide', detail: 'only if crowded', everyYears: { from: 3, to: 5 } })),
    ).toBe('Divide (only if crowded, every 3–5 years)')
    expect(careTaskTitle(task({ action: 'divide', everyYears: { from: 4, to: 4 } }))).toBe(
      'Divide (every 4 years)',
    )
    expect(careTaskTitle(task({ action: 'cutBack', detail: '  ' }))).toBe('Cut back')
  })
})

describe('careWeeksText', () => {
  const text = (from: number, to: number, relativeTo: CareTask['relativeTo'] = 'lastFrost') =>
    careWeeksText({ relativeTo, weeks: { from, to } })

  it('says before, after or around the frost date it counts from', () => {
    expect(text(-4, -2)).toBe('2 to 4 weeks before last spring frost')
    expect(text(1, 3, 'firstFrost')).toBe('1 to 3 weeks after first fall frost')
    expect(text(-2, 1)).toBe('2 weeks before to 1 week after last spring frost')
    expect(text(-1, 2, 'firstFrost')).toBe('1 week before to 2 weeks after first fall frost')
  })

  it('handles a range that starts or ends on the frost date', () => {
    expect(text(-4, 0)).toBe('from 4 weeks before last spring frost to the frost date')
    expect(text(0, 3, 'firstFrost')).toBe('from the first fall frost to 3 weeks after')
    expect(text(0, 1)).toBe('from the last spring frost to 1 week after')
  })

  it('handles a single week, and the frost date itself', () => {
    expect(text(-1, -1)).toBe('1 week before last spring frost')
    expect(text(2, 2, 'firstFrost')).toBe('2 weeks after first fall frost')
    expect(text(0, 0)).toBe('on the last spring frost')
    expect(text(-2, -1)).toBe('1 to 2 weeks before last spring frost')
  })
})

describe('careTaskText', () => {
  it('is the title, then when', () => {
    expect(careTaskText(task({ action: 'cutBack' }))).toBe(
      'Cut back: 2 to 4 weeks before last spring frost',
    )
    const [prune] = findPerennial('perennial-lilac')!.care
    expect(careTaskText(prune)).toBe(
      'Prune (right after flowering): 3 to 6 weeks after last spring frost',
    )
  })
})

describe('careEventTitle and careTitleDetail', () => {
  it('shortens the title to the action, moving the detail to a sentence for the tips', () => {
    const prune = task({ action: 'prune', detail: 'while dormant, before buds open' })
    expect(careEventTitle(prune)).toBe('Prune')
    expect(careTitleDetail(prune)).toBe('While dormant, before buds open.')
    expect(careEventTitle(task({ action: 'water' }))).toBe('Water')
    expect(careTitleDetail(task({ action: 'water' }))).toBeUndefined()
  })

  it('keeps the full title for a task not needed every year, since the condition matters', () => {
    const divide = task({ action: 'divide', detail: 'only if crowded', everyYears: { from: 3, to: 5 } })
    expect(careEventTitle(divide)).toBe('Divide (only if crowded, every 3–5 years)')
    expect(careTitleDetail(divide)).toBeUndefined()
  })
})
