import { describe, expect, it } from 'vitest'
import { plantPhotoUrl } from './plantPhotos'
import { PLANTS } from './plants'

describe('plantPhotoUrl', () => {
  it('has a bundled photo for every catalog plant', () => {
    for (const plant of PLANTS) {
      const url = plantPhotoUrl(plant.id)
      expect(url, plant.id).toMatch(new RegExp(`${plant.id}\\.jpg`))
      // Bundled with the app, never hot-linked.
      expect(url, plant.id).not.toMatch(/^https?:/)
    }
  })

  it('matches whole ids, including ones with a hyphen', () => {
    expect(plantPhotoUrl('bok-choy')).toMatch(/bok-choy\.jpg/)
    // A partial id must not match the end of a file name such as bottle-gourd.jpg.
    expect(plantPhotoUrl('gourd')).toBeUndefined()
  })

  it('returns undefined for a plant with no photo', () => {
    expect(plantPhotoUrl('no-such-plant')).toBeUndefined()
    expect(plantPhotoUrl('')).toBeUndefined()
  })
})
