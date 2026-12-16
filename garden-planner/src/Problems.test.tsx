// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { PROBLEMS, problemsForPlants } from './lib/problems'
import { defaultState, saveState, type StorageLike } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

// No problem has a photo here, whatever files are in src/assets/problems, so these tests
// don't change as photos are added (see ProblemPhotos.test.tsx for rows with a photo).
vi.mock('./lib/problemPhotos', () => ({ problemPhotoUrl: () => undefined }))

const TODAY = '2026-12-07'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Storage for a user with a 2027 last frost and these plants. */
function gardenStorage(plantIds: string[]): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    { ...defaultState(), settings: { lastFrost: '2027-05-05' }, selectedPlantIds: plantIds },
    storage,
  )
  return storage
}

/** Renders the app straight on the Problems page. */
function renderProblems(storage: StorageLike) {
  window.history.replaceState(null, '', '#plant-health')
  return render(<App storage={storage} today={TODAY} />)
}

function filterCheckbox(): HTMLElement {
  return screen.getByRole('checkbox', { name: 'Only show plants in my garden' })
}

/** The names of the problems listed, in page order. */
function shownNames(): string[] {
  return Array.from(document.querySelectorAll('.problem-name'), (el) => el.textContent ?? '')
}

/** A problem's <summary>, found by the problem's name. */
function summaryFor(name: string): HTMLElement {
  const summary = screen.getByText(name, { selector: '.problem-name' }).closest('summary')
  if (summary === null) throw new Error(`No summary for ${name}`)
  return summary
}

describe('Plant health page navigation', () => {
  it('is in the nav after Notes, and switching to it focuses the heading and sets the title', async () => {
    const user = userEvent.setup()
    render(<App storage={gardenStorage(['tomato'])} today={TODAY} />)
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Setup',
      'My plan',
      'Notes',
      'Plant health',
      'Hydroponics',
    ])
    const link = within(nav).getByRole('link', { name: 'Plant health' })
    expect(link).toHaveAttribute('href', '#plant-health')
    expect(link).not.toHaveAttribute('aria-current')

    await goToPage(user, 'Plant health')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { level: 2, name: 'Plant health' })).toHaveFocus()
    expect(document.title).toBe('Plant health – Garden planner')
  })

  it('is never the default page', () => {
    render(<App storage={gardenStorage(['tomato'])} today={TODAY} />)
    expect(screen.getByRole('heading', { level: 2, name: 'My plan' })).toBeInTheDocument()
  })
})

describe('Plant health page content', () => {
  it('links to the extension office finder and shows the three sections in order', () => {
    renderProblems(new MemoryStorage())
    const link = screen.getByRole('link', { name: 'local extension office' })
    expect(link).toHaveAttribute(
      'href',
      'https://extension.org/find-cooperative-extension-in-your-state/',
    )
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Pests',
      'Diseases',
      'Growing problems',
    ])
  })

  it('lists problems alphabetically within each section', () => {
    renderProblems(new MemoryStorage())
    const pests = screen.getByRole('region', { name: 'Pests' })
    const names = Array.from(pests.querySelectorAll('.problem-name'), (el) => el.textContent)
    expect(names[0]).toBe('Aphids')
    expect(names).toEqual(
      [...names].sort((a, b) => (a ?? '').localeCompare(b ?? '', 'en', { sensitivity: 'base' })),
    )
  })

  it('says what each problem affects in its summary', () => {
    renderProblems(new MemoryStorage())
    expect(summaryFor('Cabbage worms')).toHaveTextContent('Affects: Bok choy, Broccoli')
    expect(summaryFor('Damping off')).toHaveTextContent('Affects: Seedlings started indoors')
    expect(summaryFor('Yellowing lower leaves')).toHaveTextContent('Affects: Any plant')
  })

  it('starts collapsed, and opening a problem shows its signs and what to do', async () => {
    const user = userEvent.setup()
    renderProblems(new MemoryStorage())
    const summary = summaryFor('Tomato hornworms')
    const details = summary.closest('details')
    expect(details).not.toHaveAttribute('open')
    const body = within(details!)
    expect(body.getByText('Dark droppings on the leaves below.')).not.toBeVisible()

    await user.click(summary)
    expect(details).toHaveAttribute('open')
    expect(body.getByRole('heading', { level: 4, name: 'Signs' })).toBeVisible()
    expect(body.getByRole('heading', { level: 4, name: 'What to do' })).toBeVisible()
    expect(body.getByText('Dark droppings on the leaves below.')).toBeVisible()
    expect(
      body.getByText('For many young caterpillars, spray Bt (Bacillus thuringiensis).'),
    ).toBeVisible()
    // No photo (mocked), so no large photo in the body.
    expect(details!.querySelector('.problem-photo-large')).toBeNull()
  })
})

describe('Only show plants in my garden', () => {
  it('is on by default for a garden with plants, and turning it off shows every problem', async () => {
    const user = userEvent.setup()
    renderProblems(gardenStorage(['tomato']))
    const checkbox = filterCheckbox()
    expect(checkbox).toBeChecked()

    const forTomato = problemsForPlants(PROBLEMS, ['tomato'])
    expect(shownNames()).toHaveLength(forTomato.length)
    expect(shownNames()).toContain('Tomato hornworms')
    expect(shownNames()).not.toContain('Cabbage worms')
    expect(shownNames()).not.toContain('Tulip fire')
    // Nothing is announced when the page opens.
    expect(screen.getByRole('status')).toHaveTextContent('')

    await user.click(checkbox)
    expect(checkbox).not.toBeChecked()
    expect(shownNames()).toHaveLength(PROBLEMS.length)
    expect(shownNames()).toContain('Cabbage worms')
    expect(screen.getByRole('status')).toHaveTextContent(`Showing ${PROBLEMS.length} problems`)

    await user.click(checkbox)
    expect(shownNames()).toHaveLength(forTomato.length)
    expect(screen.getByRole('status')).toHaveTextContent(`Showing ${forTomato.length} problems`)
  })

  it('leaves out a section with no problems for the garden', () => {
    // Carrot has no pests or diseases in the catalog.
    renderProblems(gardenStorage(['carrot']))
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Growing problems',
    ])
    expect(shownNames()).toEqual(['Forked or twisted carrots', 'Yellowing lower leaves'])
  })

  it('is not shown for an empty garden, which sees every problem', () => {
    renderProblems(new MemoryStorage())
    expect(
      screen.queryByRole('checkbox', { name: 'Only show plants in my garden' }),
    ).not.toBeInTheDocument()
    expect(shownNames()).toHaveLength(PROBLEMS.length)
  })
})

describe('Plant health page accessibility', () => {
  it('has no axe violations for an empty garden, closed and open', async () => {
    const user = userEvent.setup()
    renderProblems(new MemoryStorage())
    expect(await axeViolations()).toEqual([])
    await user.click(summaryFor('Aphids'))
    await user.click(summaryFor('Damping off'))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with the filter on and off', async () => {
    const user = userEvent.setup()
    renderProblems(gardenStorage(['tomato', 'carrot']))
    await user.click(summaryFor('Early blight'))
    expect(await axeViolations()).toEqual([])
    await user.click(filterCheckbox())
    expect(await axeViolations()).toEqual([])
  })
})
