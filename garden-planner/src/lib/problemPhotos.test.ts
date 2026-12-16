import { describe, expect, it } from 'vitest'
import { problemPhotoUrl } from './problemPhotos'
import { PROBLEMS } from './problems'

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
