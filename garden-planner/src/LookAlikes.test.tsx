// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultState, saveState } from './lib/storage'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

// No photos, so these tests don't depend on asset files.
vi.mock('./lib/problemPhotos', () => ({ problemPhotoUrl: () => undefined }))
vi.mock('./lib/hydroProblemPhotos', () => ({ hydroProblemPhotoUrl: () => undefined }))

const TODAY = '2026-12-07'

// jsdom has neither; tests that need them set them, and they're put back after each test.
const originalScrollIntoView = Element.prototype.scrollIntoView
const originalMatchMedia = window.matchMedia

afterEach(() => {
  cleanup()
  resetHash()
  Element.prototype.scrollIntoView = originalScrollIntoView
  window.matchMedia = originalMatchMedia
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Storage for a user with only tomatoes in the garden. */
function tomatoStorage(): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    { ...defaultState(), settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] },
    storage,
  )
  return storage
}

function renderAt(hash: string, storage = new MemoryStorage()) {
  window.history.replaceState(null, '', hash)
  return render(<App storage={storage} today={TODAY} />)
}

function detailsFor(name: string): HTMLDetailsElement {
  const details = screen.getByText(name, { selector: '.problem-name' }).closest('details')
  if (details === null) throw new Error(`No details for ${name}`)
  return details
}

function summaryOf(details: HTMLDetailsElement): HTMLElement {
  const summary = details.querySelector('summary')
  if (summary === null) throw new Error('No summary')
  return summary
}

/** The "Could also be" list inside a row. */
function lookAlikeList(details: HTMLDetailsElement): HTMLElement {
  const heading = within(details).getByRole('heading', { level: 4, name: 'Could also be' })
  const list = heading.nextElementSibling
  if (!(list instanceof HTMLUListElement)) throw new Error('No list after Could also be')
  return list
}

describe('Could also be (garden)', () => {
  it('lists each look-alike as a button with how to tell it apart, after What to do', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health')
    const row = detailsFor('Late blight')
    await user.click(summaryOf(row))

    const headings = within(row)
      .getAllByRole('heading', { level: 4 })
      .map((h) => h.textContent)
    expect(headings).toEqual(['Signs', 'What to do', 'Could also be'])

    const items = within(lookAlikeList(row)).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(within(items[0]).getByRole('button', { name: 'Early blight' })).toBeInTheDocument()
    expect(items[0]).toHaveTextContent(/^Early blight: .+\.$/)
  })

  it('leaves out the section for a problem with no look-alikes', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health')
    const row = detailsFor('Tulip fire')
    await user.click(summaryOf(row))
    expect(within(row).queryByRole('heading', { name: 'Could also be' })).not.toBeInTheDocument()
  })

  it('opens the look-alike’s row and focuses its summary, without changing the address', async () => {
    const user = userEvent.setup()
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    renderAt('#plant-health')
    const late = detailsFor('Late blight')
    const early = detailsFor('Early blight')
    await user.click(summaryOf(late))
    expect(early.open).toBe(false)

    await user.click(within(late).getByRole('button', { name: 'Early blight' }))

    expect(early.open).toBe(true)
    expect(summaryOf(early)).toHaveFocus()
    expect(late.open).toBe(true)
    expect(window.location.hash).toBe('#plant-health')
    expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('works by keyboard, and scrolls without animation under reduced motion', async () => {
    const user = userEvent.setup()
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    renderAt('#plant-health')
    const late = detailsFor('Late blight')
    const early = detailsFor('Early blight')
    late.open = true

    within(late).getByRole('button', { name: 'Early blight' }).focus()
    await user.keyboard('{Enter}')

    expect(early.open).toBe(true)
    expect(summaryOf(early)).toHaveFocus()
    expect(scrolled).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
  })

  it('shows a look-alike hidden by the my-garden filter as plain text, not a button', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', tomatoStorage())
    expect(screen.getByRole('checkbox', { name: 'Only show plants in my garden' })).toBeChecked()
    // Yellowing lower leaves applies to all plants; Spider mites affects tomatoes, Downy mildew doesn't.
    const row = detailsFor('Yellowing lower leaves')
    await user.click(summaryOf(row))
    const list = lookAlikeList(row)

    expect(within(list).getByRole('button', { name: 'Spider mites' })).toBeInTheDocument()
    expect(within(list).queryByRole('button', { name: 'Downy mildew' })).not.toBeInTheDocument()
    // Plain text, with a note for screen readers saying why it isn't a button.
    const hidden = within(list).getByText('(not listed: filtered to your garden)', { exact: false })
    expect(hidden).toHaveClass('visually-hidden')
    expect(hidden.parentElement).toHaveTextContent(
      /^Downy mildew \(not listed: filtered to your garden\)$/,
    )

    // Turning the filter off makes it a button again.
    await user.click(screen.getByRole('checkbox', { name: 'Only show plants in my garden' }))
    expect(
      within(lookAlikeList(detailsFor('Yellowing lower leaves'))).getByRole('button', {
        name: 'Downy mildew',
      }),
    ).toBeInTheDocument()
  })

  it('passes axe with rows open that have look-alikes, and keeps headings in order', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', tomatoStorage())
    await user.click(summaryOf(detailsFor('Yellowing lower leaves')))
    await user.click(summaryOf(detailsFor('Late blight')))
    // h3 sections, with the rows' h4s inside them.
    const row = detailsFor('Late blight')
    const section = row.closest('section')
    expect(section).not.toBeNull()
    expect(within(section as HTMLElement).getByRole('heading', { level: 3 })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })
})

describe('Could also be (hydroponics)', () => {
  it('opens and focuses the look-alike in the hydroponics view, keeping the address', async () => {
    const user = userEvent.setup()
    Element.prototype.scrollIntoView = vi.fn()
    renderAt('#plant-health/hydroponics')
    const rootRot = detailsFor('Root rot')
    await user.click(summaryOf(rootRot))
    const items = within(lookAlikeList(rootRot)).getAllByRole('listitem')
    expect(items).toHaveLength(1)

    await user.click(within(items[0]).getByRole('button'))

    const target = document.getElementById('problem-wilting')
    expect(target).toBeInstanceOf(HTMLDetailsElement)
    expect((target as HTMLDetailsElement).open).toBe(true)
    expect(summaryOf(target as HTMLDetailsElement)).toHaveFocus()
    expect(window.location.hash).toBe('#plant-health/hydroponics')
    expect(await axeViolations()).toEqual([])
  })
})
