// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type * as ProblemsModule from './lib/problems'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

// Hoisted with the vi.mock calls below, which use it.
const ALT = vi.hoisted(() => 'Green aphids clustered on a stem.')

// Every problem has a photo here, whatever files are in src/assets/problems.
vi.mock('./lib/problemPhotos', () => ({ problemPhotoUrl: (id: string) => `/photos/${id}.jpg` }))

// Aphids gets a known photo description, whatever the catalog says.
vi.mock('./lib/problems', async (importOriginal) => {
  const original = await importOriginal<typeof ProblemsModule>()
  return {
    ...original,
    PROBLEMS: original.PROBLEMS.map((p) => (p.id === 'aphids' ? { ...p, photoAlt: ALT } : p)),
  }
})

afterEach(() => {
  cleanup()
  resetHash()
})

function detailsFor(name: string): HTMLDetailsElement {
  const details = screen.getByText(name, { selector: '.problem-name' }).closest('details')
  if (details === null) throw new Error(`No details for ${name}`)
  return details
}

describe('Plant health page photos', () => {
  it('shows a decorative small photo in the summary and a described 160px photo when open', async () => {
    const user = userEvent.setup()
    copyIndexHtmlLangAndTitle()
    window.history.replaceState(null, '', '#plant-health')
    render(<App storage={new MemoryStorage()} today="2026-12-07" />)
    const details = detailsFor('Aphids')
    const summary = details.querySelector('summary')!

    const small = summary.querySelector('img')
    expect(small).toHaveAttribute('src', '/photos/aphids.jpg')
    expect(small).toHaveAttribute('alt', '')

    await user.click(summary)
    const large = screen.getByRole('img', { name: ALT })
    expect(details).toContainElement(large)
    expect(large).toHaveAttribute('src', '/photos/aphids.jpg')
    expect(large).toHaveAttribute('width', '160')
    expect(large).toHaveAttribute('height', '160')
    expect(large).toBeVisible()
    expect(await axeViolations()).toEqual([])
  })
})
