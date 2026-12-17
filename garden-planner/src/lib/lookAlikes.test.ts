import { describe, expect, it } from 'vitest'
import { HYDRO_PROBLEMS } from './hydroProblems'
import { lookAlikeItems, problemRowId } from './lookAlikes'
import { PROBLEMS, type ProblemInfo } from './problems'

function info(id: string, name: string, lookAlikes?: ProblemInfo['lookAlikes']): ProblemInfo {
  return { id, name, signs: ['A sign.'], whatToDo: ['Do this.'], lookAlikes }
}

const CATALOG = [
  info('a', 'Alpha', [
    { id: 'b', how: 'B is blue.' },
    { id: 'missing', how: 'Not in the catalog.' },
    { id: 'c', how: 'C is curly.' },
  ]),
  info('b', 'Beta'),
  info('c', 'Gamma'),
]

describe('lookAlikeItems', () => {
  it('names each look-alike in the order listed, leaving out unknown ids', () => {
    expect(lookAlikeItems(CATALOG[0], CATALOG, new Set(['a', 'b', 'c']))).toEqual([
      { id: 'b', name: 'Beta', how: 'B is blue.', shown: true },
      { id: 'c', name: 'Gamma', how: 'C is curly.', shown: true },
    ])
  })

  it('marks look-alikes whose rows aren’t shown', () => {
    expect(lookAlikeItems(CATALOG[0], CATALOG, new Set(['a', 'c'])).map((i) => i.shown)).toEqual([
      false,
      true,
    ])
  })

  it('is empty for a problem without look-alikes', () => {
    expect(lookAlikeItems(CATALOG[1], CATALOG, new Set(['b']))).toEqual([])
  })
})

describe('problemRowId', () => {
  it('prefixes the problem id', () => {
    expect(problemRowId('late-blight')).toBe('problem-late-blight')
  })
})

// The look-alikes as written in the spec, so a typo in either catalog can't slip through.
const GARDEN_PAIRS: Record<string, string[]> = {
  'powdery-mildew': ['downy-mildew', 'aphids'],
  'downy-mildew': ['powdery-mildew', 'yellow-leaves'],
  'early-blight': ['late-blight'],
  'late-blight': ['early-blight'],
  'flea-beetle': ['slugs', 'cabbage-worm'],
  slugs: ['flea-beetle', 'cabbage-worm'],
  'cabbage-worm': ['slugs', 'flea-beetle'],
  'spider-mites': ['yellow-leaves'],
  'yellow-leaves': ['spider-mites', 'downy-mildew'],
  'squash-vine-borer': ['cucumber-beetle'],
  'cucumber-beetle': ['squash-vine-borer'],
  sunscald: ['blossom-end-rot'],
  'blossom-end-rot': ['sunscald'],
  'leggy-seedlings': ['damping-off'],
  'damping-off': ['leggy-seedlings'],
}

const HYDRO_PAIRS: Record<string, string[]> = {
  'powdery-mildew': ['downy-mildew', 'aphids', 'salt-buildup'],
  'downy-mildew': ['powdery-mildew', 'pale-leaves'],
  aphids: ['powdery-mildew', 'whiteflies'],
  whiteflies: ['aphids'],
  thrips: ['spider-mites'],
  'spider-mites': ['thrips'],
  'nutrient-burn': ['tip-burn', 'light-burn'],
  'tip-burn': ['nutrient-burn'],
  'light-burn': ['nutrient-burn'],
  'root-rot': ['wilting'],
  wilting: ['root-rot'],
  'pale-leaves': ['stretching', 'light-burn'],
  stretching: ['pale-leaves'],
  'damping-off': ['root-rot'],
  'gray-mold': ['powdery-mildew'],
  algae: ['salt-buildup'],
  'salt-buildup': ['algae', 'powdery-mildew'],
}

describe.each([
  ['garden', PROBLEMS as readonly ProblemInfo[], GARDEN_PAIRS],
  ['hydroponic', HYDRO_PROBLEMS, HYDRO_PAIRS],
] as const)('%s look-alikes', (_name, catalog, pairs) => {
  const ids = new Set(catalog.map((p) => p.id))

  it('match the spec exactly', () => {
    const actual = Object.fromEntries(
      catalog
        .filter((p) => p.lookAlikes !== undefined)
        .map((p) => [p.id, (p.lookAlikes ?? []).map((l) => l.id)]),
    )
    expect(actual).toEqual(pairs)
  })

  it.each(catalog.filter((p) => p.lookAlikes !== undefined).map((p) => [p.id, p] as const))(
    '%s lists existing, distinct other problems, each with a sentence',
    (id, problem) => {
      const lookAlikes = problem.lookAlikes ?? []
      expect(lookAlikes.length).toBeGreaterThan(0)
      expect(new Set(lookAlikes.map((l) => l.id)).size).toBe(lookAlikes.length)
      for (const lookAlike of lookAlikes) {
        expect(ids.has(lookAlike.id), `${id} → ${lookAlike.id}`).toBe(true)
        expect(lookAlike.id).not.toBe(id)
        expect(lookAlike.how.trim()).not.toBe('')
        expect(lookAlike.how).toMatch(/\.$/)
        expect(lookAlike.how).not.toContain("'")
      }
    },
  )
})
