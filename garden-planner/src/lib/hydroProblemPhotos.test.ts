import { describe, expect, it } from 'vitest'
import { hydroProblemPhotoUrl } from './hydroProblemPhotos'
import { HYDRO_PROBLEMS } from './hydroProblems'
import creditsMarkdown from '../assets/hydro-problems/CREDITS.md?raw'
import { CC_BY_LICENSE, parseCreditsTable } from './creditsTable'

describe('hydroProblemPhotoUrl', () => {
  it('returns a bundled photo or nothing for each problem', () => {
    for (const problem of HYDRO_PROBLEMS) {
      const url = hydroProblemPhotoUrl(problem.id)
      if (url === undefined) continue
      expect(url, problem.id).toMatch(new RegExp(`${problem.id}\\.jpg`))
      // Bundled with the app, never hot-linked.
      expect(url, problem.id).not.toMatch(/^https?:/)
    }
  })

  it('has a description (photoAlt) for every problem with a photo', () => {
    for (const problem of HYDRO_PROBLEMS) {
      if (hydroProblemPhotoUrl(problem.id) === undefined) continue
      expect(problem.photoAlt?.trim(), problem.id).toBeTruthy()
    }
  })

  it('returns undefined for an id with no photo', () => {
    expect(hydroProblemPhotoUrl('no-such-problem')).toBeUndefined()
    expect(hydroProblemPhotoUrl('')).toBeUndefined()
    // Garden-only problems' photos live in another folder and aren't picked up here.
    expect(hydroProblemPhotoUrl('tomato-hornworm')).toBeUndefined()
  })
})

/** The rows of src/assets/hydro-problems/CREDITS.md's table, by problem id. */
const creditRows = () => parseCreditsTable(creditsMarkdown)

describe('hydroponic photo credits', () => {
  it('has the five reused garden photos, two of them credited CC BY', () => {
    const withPhoto = HYDRO_PROBLEMS.filter((p) => hydroProblemPhotoUrl(p.id) !== undefined)
    expect(withPhoto.map((p) => p.id)).toEqual([
      'aphids',
      'damping-off',
      'downy-mildew',
      'powdery-mildew',
      'spider-mites',
    ])
    const credited = HYDRO_PROBLEMS.filter((p) => p.photoCredit !== undefined)
    expect(credited.map((p) => p.id)).toEqual(['damping-off', 'downy-mildew'])
  })

  it('gives every credited photo all its fields', () => {
    for (const { id, photoCredit, photoAlt } of HYDRO_PROBLEMS) {
      if (photoCredit === undefined) continue
      expect(photoCredit.author.trim(), id).toBeTruthy()
      expect(photoCredit.license, id).toMatch(CC_BY_LICENSE)
      expect(photoCredit.licenseUrl, id).toMatch(/^https:\/\/creativecommons\.org\/licenses\/by\/\d\.\d\//)
      expect(photoCredit.sourceUrl, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
      expect(photoAlt?.trim(), id).toBeTruthy()
      expect(hydroProblemPhotoUrl(id), id).toBeDefined()
    }
  })

  it('lists every bundled photo in CREDITS.md, with an author exactly for CC BY ones', () => {
    const rows = creditRows()
    for (const problem of HYDRO_PROBLEMS) {
      if (hydroProblemPhotoUrl(problem.id) === undefined) continue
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

  it('has a bundled photo and a problem for every CREDITS.md row, and credits CC BY rows in the app', () => {
    for (const [id, row] of creditRows()) {
      const problem = HYDRO_PROBLEMS.find((p) => p.id === id)
      expect(problem, id).toBeDefined()
      expect(hydroProblemPhotoUrl(id), id).toBeDefined()
      if (!row.license.startsWith('CC BY')) continue
      expect(row.license, id).toMatch(CC_BY_LICENSE)
      expect(row.author, id).not.toBe('—')
      expect(problem?.photoCredit, id).toBeDefined()
    }
  })
})
