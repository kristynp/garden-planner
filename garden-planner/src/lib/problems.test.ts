import { describe, expect, it } from 'vitest'
import { PLANTS } from './plants'
import {
  affectsText,
  groupProblemsByKind,
  PROBLEM_KINDS,
  problemCountText,
  problemPlantIds,
  PROBLEMS,
  problemsForPlants,
  type Problem,
} from './problems'

const PLANT_IDS = new Set(PLANTS.map((p) => p.id))

function problem(id: string, kind: Problem['kind'], plants: Problem['plants'], name = id): Problem {
  return { id, name, kind, plants, signs: ['A sign.'], whatToDo: ['Do this.'] }
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' })

describe('PROBLEMS catalog', () => {
  it('has unique ids', () => {
    const ids = PROBLEMS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(PROBLEMS.map((p) => [p.id, p] as const))('%s is well formed', (_id, p) => {
    expect(p.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(p.name.trim()).not.toBe('')
    expect(PROBLEM_KINDS).toContain(p.kind)
    expect(p.signs.length).toBeGreaterThan(0)
    expect(p.whatToDo.length).toBeGreaterThan(0)
    for (const text of [...p.signs, ...p.whatToDo]) expect(text.trim()).not.toBe('')
    if (Array.isArray(p.plants)) {
      expect(p.plants.length).toBeGreaterThan(0)
      expect(new Set(p.plants).size).toBe(p.plants.length)
      for (const id of p.plants) expect(PLANT_IDS.has(id), `${p.id}: ${id}`).toBe(true)
    }
    if (p.photoAlt !== undefined) expect(p.photoAlt.trim()).not.toBe('')
  })

  it('lists problems grouped by kind, in alphabetical order by name within each kind', () => {
    const kindOrder = PROBLEMS.map((p) => PROBLEM_KINDS.indexOf(p.kind))
    expect(kindOrder).toEqual([...kindOrder].sort((a, b) => a - b))
    for (const kind of PROBLEM_KINDS) {
      const names = PROBLEMS.filter((p) => p.kind === kind).map((p) => p.name)
      expect(names).toEqual([...names].sort(byName))
    }
  })

  it('uses typographic apostrophes, like the rest of the app’s text', () => {
    for (const p of PROBLEMS) {
      for (const text of [p.name, ...p.signs, ...p.whatToDo]) expect(text).not.toContain("'")
    }
  })
})

describe('problemPlantIds', () => {
  it('returns listed ids in catalog order', () => {
    expect(problemPlantIds({ plants: ['tomato', 'basil', 'pepper'] })).toEqual([
      'basil',
      'pepper',
      'tomato',
    ])
  })

  it('leaves out ids that are not in the catalog', () => {
    expect(problemPlantIds({ plants: ['tomato', 'not-a-plant'] })).toEqual(['tomato'])
    expect(problemPlantIds({ plants: [] })).toEqual([])
  })

  it("resolves 'started-indoors' to every plant with a startIndoors range", () => {
    const ids = problemPlantIds({ plants: 'started-indoors' })
    expect(ids).toEqual(PLANTS.filter((p) => p.startIndoors).map((p) => p.id))
    expect(ids).toContain('tomato')
    // Direct-sown and fall-planted plants are left out.
    expect(ids).not.toContain('carrot')
    expect(ids).not.toContain('garlic')
  })

  it("resolves 'all' to every plant", () => {
    expect(problemPlantIds({ plants: 'all' })).toEqual(PLANTS.map((p) => p.id))
  })
})

describe('problemsForPlants', () => {
  const tomatoOnly = problem('a', 'pest', ['tomato'])
  const carrotOnly = problem('b', 'pest', ['carrot'])
  const indoors = problem('c', 'disease', 'started-indoors')
  const any = problem('d', 'growing', 'all')
  const all = [tomatoOnly, carrotOnly, indoors, any]

  it('keeps problems that affect any of the plants, in the order given', () => {
    expect(problemsForPlants(all, ['tomato'])).toEqual([tomatoOnly, indoors, any])
    expect(problemsForPlants(all, ['carrot'])).toEqual([carrotOnly, any])
    expect(problemsForPlants(all, ['carrot', 'tomato'])).toEqual(all)
  })

  it("matches 'started-indoors' only for plants started indoors", () => {
    expect(problemsForPlants([indoors], ['garlic'])).toEqual([])
    expect(problemsForPlants([indoors], ['basil'])).toEqual([indoors])
  })

  it('returns nothing for no plants or unknown plants', () => {
    expect(problemsForPlants(all, [])).toEqual([])
    expect(problemsForPlants(all, ['not-a-plant'])).toEqual([])
  })

  it('always includes the catalog’s any-plant problems for a garden with a plant', () => {
    for (const plant of PLANTS) {
      expect(problemsForPlants(PROBLEMS, [plant.id]).length, plant.id).toBeGreaterThan(0)
    }
  })
})

describe('groupProblemsByKind', () => {
  it('orders groups pests, diseases, growing problems, and sorts each by name', () => {
    const groups = groupProblemsByKind([
      problem('g', 'growing', 'all', 'Zeta'),
      problem('d', 'disease', 'all', 'beta'),
      problem('p2', 'pest', 'all', 'Mites'),
      problem('p1', 'pest', 'all', 'aphids'),
      problem('d2', 'disease', 'all', 'Alpha'),
    ])
    expect(groups.map((g) => [g.kind, g.problems.map((p) => p.id)])).toEqual([
      ['pest', ['p1', 'p2']],
      ['disease', ['d2', 'd']],
      ['growing', ['g']],
    ])
  })

  it('leaves out kinds with no problems', () => {
    const groups = groupProblemsByKind([problem('g', 'growing', 'all')])
    expect(groups.map((g) => g.kind)).toEqual(['growing'])
    expect(groupProblemsByKind([])).toEqual([])
  })

  it('does not change the list passed in', () => {
    const list = [problem('b', 'pest', 'all', 'B'), problem('a', 'pest', 'all', 'A')]
    groupProblemsByKind(list)
    expect(list.map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('groups the whole catalog with every problem once', () => {
    const groups = groupProblemsByKind(PROBLEMS)
    expect(groups.map((g) => g.kind)).toEqual(['pest', 'disease', 'growing'])
    expect(groups.flatMap((g) => g.problems)).toEqual(PROBLEMS)
  })
})

describe('affectsText', () => {
  it('names the plants in catalog order', () => {
    expect(affectsText({ plants: ['tomato', 'pepper', 'bok-choy'] })).toBe(
      'Bok choy, Pepper, Tomato',
    )
    expect(affectsText({ plants: ['tomato'] })).toBe('Tomato')
  })

  it('describes the special plant groups in words', () => {
    expect(affectsText({ plants: 'started-indoors' })).toBe('Seedlings started indoors')
    expect(affectsText({ plants: 'all' })).toBe('Any plant')
  })
})

describe('problemCountText', () => {
  it('counts problems, singular for one', () => {
    expect(problemCountText(14)).toBe('Showing 14 problems')
    expect(problemCountText(1)).toBe('Showing 1 problem')
    expect(problemCountText(0)).toBe('Showing 0 problems')
  })
})
