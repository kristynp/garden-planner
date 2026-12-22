import { describe, expect, it } from 'vitest'
import { plantPhotoUrl } from './plantPhotos'
import { PLANTS } from './plants'
import { PERENNIALS } from './perennials'
import creditsMarkdown from '../assets/plants/CREDITS.md?raw'

/** The cells of a plant's CREDITS.md row ("| id | `file` | license | [title](url) |"). */
function creditCells(id: string): string[] | undefined {
  const line = creditsMarkdown.split('\n').find((l) => l.startsWith(`| ${id} |`))
  return line?.split('|').slice(1, -1).map((c) => c.trim())
}

describe('plantPhotoUrl', () => {
  it('has a bundled photo for every catalog plant', () => {
    for (const plant of PLANTS) {
      const url = plantPhotoUrl(plant.id)
      expect(url, plant.id).toMatch(new RegExp(`${plant.id}\\.jpg`))
      // Bundled with the app, never hot-linked.
      expect(url, plant.id).not.toMatch(/^https?:/)
    }
  })

  it('has a bundled photo and a public domain or CC0 credits row for every built-in perennial', () => {
    expect(PERENNIALS.length).toBeGreaterThan(0)
    for (const { id } of PERENNIALS) {
      const url = plantPhotoUrl(id)
      expect(url, id).toMatch(new RegExp(`${id}\\.jpg`))
      expect(url, id).not.toMatch(/^https?:/)
      const cells = creditCells(id)
      expect(cells, id).toHaveLength(4)
      const [, file, license, source] = cells ?? []
      expect(file, id).toBe(`\`${id}.jpg\``)
      // CC BY would need a visible credit in the app; built-in perennials use none.
      expect(license, id).toMatch(/^(Public domain|CC0)$/)
      expect(source, id).toMatch(/\]\(https:\/\/commons\.wikimedia\.org\/wiki\/File:\S+\)$/)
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
