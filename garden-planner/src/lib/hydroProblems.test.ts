import { describe, expect, it } from 'vitest'
import { HYDRO_PROBLEMS } from './hydroProblems'

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' })

describe('HYDRO_PROBLEMS catalog', () => {
  it('has the twenty hydroponic problems, with unique ids', () => {
    const ids = HYDRO_PROBLEMS.map((p) => p.id)
    expect(ids).toHaveLength(20)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(HYDRO_PROBLEMS.map((p) => [p.id, p] as const))('%s is well formed', (_id, p) => {
    expect(p.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(p.name.trim()).not.toBe('')
    expect(p.signs.length).toBeGreaterThan(0)
    expect(p.whatToDo.length).toBeGreaterThan(0)
    for (const text of [...p.signs, ...p.whatToDo]) expect(text.trim()).not.toBe('')
    expect(new Set(p.signs).size, 'signs are unique (used as React keys)').toBe(p.signs.length)
    expect(new Set(p.whatToDo).size, 'steps are unique (used as React keys)').toBe(
      p.whatToDo.length,
    )
    if (p.photoAlt !== undefined) expect(p.photoAlt.trim()).not.toBe('')
  })

  it('lists problems in alphabetical order by name', () => {
    const names = HYDRO_PROBLEMS.map((p) => p.name)
    expect(names).toEqual([...names].sort(byName))
    expect(names[0]).toBe('Algae')
    expect(names.at(-1)).toBe('Whiteflies')
    // A name with a space sorts before a longer word with the same start.
    expect(names.indexOf('White crust')).toBe(names.length - 2)
    expect(names.indexOf('Root rot')).toBeLessThan(names.indexOf('Roots filling the reservoir'))
  })

  it('uses typographic apostrophes, like the rest of the app’s text', () => {
    for (const p of HYDRO_PROBLEMS) {
      for (const text of [p.name, ...p.signs, ...p.whatToDo, p.photoAlt ?? '']) {
        expect(text).not.toContain("'")
      }
    }
  })
})
