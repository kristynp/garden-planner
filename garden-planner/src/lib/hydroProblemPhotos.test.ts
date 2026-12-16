import { describe, expect, it } from 'vitest'
import { hydroProblemPhotoUrl } from './hydroProblemPhotos'
import { HYDRO_PROBLEMS } from './hydroProblems'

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
    // Garden problem photos live in another folder and aren't picked up here.
    expect(hydroProblemPhotoUrl('aphids')).toBeUndefined()
  })
})
