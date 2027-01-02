import { describe, expect, it } from 'vitest'
import { problemPhotoUrl } from './problemPhotos'
import { PROBLEMS } from './problems'
import creditsMarkdown from '../assets/problems/CREDITS.md?raw'
import { CC_BY_LICENSE, parseCreditsTable } from './creditsTable'

describe('problemPhotoUrl', () => {
  it('returns a bundled photo or nothing for each problem', () => {
    for (const problem of PROBLEMS) {
      const url = problemPhotoUrl(problem.id)
      if (url === undefined) continue
      expect(url, problem.id).toMatch(new RegExp(`${problem.id}\\.jpg`))
      // Bundled with the app, never hot-linked.
      expect(url, problem.id).not.toMatch(/^https?:/)
    }
  })

  it('has a description (photoAlt) for every problem with a photo', () => {
    for (const problem of PROBLEMS) {
      if (problemPhotoUrl(problem.id) === undefined) continue
      expect(problem.photoAlt?.trim(), problem.id).toBeTruthy()
    }
  })

  it('returns undefined for an id with no photo', () => {
    expect(problemPhotoUrl('no-such-problem')).toBeUndefined()
    expect(problemPhotoUrl('')).toBeUndefined()
    // Partial ids never match the end of a file name.
    expect(problemPhotoUrl('blight')).toBeUndefined()
  })
})

/** The rows of src/assets/problems/CREDITS.md's table, by problem id. */
const creditRows = () => parseCreditsTable(creditsMarkdown)

describe('CC BY photo credits', () => {
  const credited = PROBLEMS.filter((p) => p.photoCredit !== undefined)

  it('gives every credited photo all its fields', () => {
    expect(credited.map((p) => p.id).sort()).toEqual([
      'bolting',
      'damping-off',
      'downy-mildew',
      'early-blight',
      'sunscald',
    ])
    for (const { id, photoCredit, photoAlt } of credited) {
      expect(photoCredit?.author.trim(), id).toBeTruthy()
      expect(photoCredit?.license, id).toMatch(CC_BY_LICENSE)
      expect(photoCredit?.licenseUrl, id).toMatch(/^https:\/\/creativecommons\.org\/licenses\/by\/\d\.\d\//)
      expect(photoCredit?.sourceUrl, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
      expect(photoAlt?.trim(), id).toBeTruthy()
      expect(problemPhotoUrl(id), id).toBeDefined()
    }
  })

  it('lists every bundled photo in CREDITS.md, with an author exactly for CC BY ones', () => {
    const rows = creditRows()
    for (const problem of PROBLEMS) {
      if (problemPhotoUrl(problem.id) === undefined) continue
      const row = rows.get(problem.id)
      expect(row, problem.id).toBeDefined()
      expect(row?.source, problem.id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
      if (problem.photoCredit === undefined) {
        expect(row?.license, problem.id).toMatch(/^(Public domain|CC0)$/)
        expect(row?.author, problem.id).toBe('—')
      } else {
        expect(row, problem.id).toEqual({
          license: problem.photoCredit.license,
          author: problem.photoCredit.author,
          source: problem.photoCredit.sourceUrl,
        })
      }
    }
  })

  it('has every CC BY row in CREDITS.md credited in the app', () => {
    for (const [id, row] of creditRows()) {
      if (!row.license.startsWith('CC BY')) continue
      expect(row.license, id).toMatch(CC_BY_LICENSE)
      expect(row.author, id).not.toBe('—')
      expect(row.author.trim(), id).toBeTruthy()
      expect(PROBLEMS.find((p) => p.id === id)?.photoCredit, id).toBeDefined()
    }
  })
})
