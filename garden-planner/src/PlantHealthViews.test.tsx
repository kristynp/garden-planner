// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { HYDRO_PROBLEMS } from './lib/hydroProblems'
import { defaultState, saveState } from './lib/storage'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

// Only Root rot (no credit) and Downy mildew (a credited CC BY photo) have photos here,
// whatever files are in src/assets/hydro-problems, so the tests cover rows with and
// without a photo, and with and without a credit.
vi.mock('./lib/hydroProblemPhotos', () => ({
  hydroProblemPhotoUrl: (id: string) =>
    id === 'root-rot' || id === 'downy-mildew' ? `/photos/${id}.jpg` : undefined,
}))
// Garden problem photos: none, so these tests don't depend on asset files.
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

/** Storage for a user with tomatoes in the garden, so the garden filter shows. */
function gardenStorage(): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    { ...defaultState(), settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] },
    storage,
  )
  return storage
}

function renderAt(hash: string, storage = new MemoryStorage()) {
  window.history.replaceState(null, '', hash === '' ? window.location.pathname : hash)
  return render(<App storage={storage} today={TODAY} />)
}

/** Renders the app straight on Plant health's Hydroponics view. */
function renderHydroView() {
  return renderAt('#plant-health/hydroponics')
}

function viewSwitch(): HTMLElement {
  return screen.getByRole('group', { name: 'Plant health view' })
}

function viewButton(name: 'Garden' | 'Hydroponics'): HTMLElement {
  return within(viewSwitch()).getByRole('button', { name })
}

function h3s(): string[] {
  return screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent ?? '')
}

function detailsFor(name: string): HTMLDetailsElement {
  const details = screen.getByText(name, { selector: '.problem-name' }).closest('details')
  if (details === null) throw new Error(`No details for ${name}`)
  return details
}

describe('Plant health view switch', () => {
  it('shows Garden by default, at #plant-health, with the switch first', () => {
    renderAt('#plant-health', gardenStorage())
    expect(viewButton('Garden')).toHaveAttribute('aria-pressed', 'true')
    expect(viewButton('Hydroponics')).toHaveAttribute('aria-pressed', 'false')
    expect(h3s()).toEqual(['Pests', 'Diseases', 'Growing problems'])
    expect(screen.getByRole('checkbox', { name: 'Only show plants in my garden' })).toBeInTheDocument()
    expect(document.title).toBe('Plant health – Garden planner')
    // The switch comes right after the page heading, before the view's content.
    const heading = screen.getByRole('heading', { level: 2, name: 'Plant health' })
    expect(heading.compareDocumentPosition(viewSwitch()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(viewSwitch().compareDocumentPosition(screen.getByText(/^Common garden problems/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('opens the Hydroponics view from its hash', () => {
    renderHydroView()
    expect(viewButton('Hydroponics')).toHaveAttribute('aria-pressed', 'true')
    expect(viewButton('Garden')).toHaveAttribute('aria-pressed', 'false')
    expect(h3s()).toEqual(['Hydroponic problems'])
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(document.title).toBe('Plant health: Hydroponics – Garden planner')
    expect(
      screen.getByText(/^Common problems in hydroponic units, how to spot them and what to do\./),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'local extension office' })).toHaveAttribute(
      'href',
      'https://extension.org/find-cooperative-extension-in-your-state/',
    )
  })

  it('falls back to Garden for an unknown sub-path, still on Plant health', () => {
    renderAt('#plant-health/pests')
    expect(screen.getByRole('heading', { level: 2, name: 'Plant health' })).toBeInTheDocument()
    expect(viewButton('Garden')).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the Plant health nav link current, pointing at #plant-health, in both views', async () => {
    const user = userEvent.setup()
    renderHydroView()
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    const link = within(nav).getByRole('link', { name: 'Plant health' })
    expect(link).toHaveAttribute('href', '#plant-health')
    expect(link).toHaveAttribute('aria-current', 'page')
    await user.click(viewButton('Garden'))
    expect(link).toHaveAttribute('aria-current', 'page')
  })

  it('switches views by click, updating the hash and title and keeping focus on the switch', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', gardenStorage())
    await user.click(viewButton('Hydroponics'))
    expect(viewButton('Hydroponics')).toHaveAttribute('aria-pressed', 'true')
    expect(h3s()).toEqual(['Hydroponic problems'])
    expect(window.location.hash).toBe('#plant-health/hydroponics')
    expect(document.title).toBe('Plant health: Hydroponics – Garden planner')
    // Wait past the hashchange the click caused: focus must stay on the pressed button.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(viewButton('Hydroponics')).toHaveFocus()

    await user.click(viewButton('Garden'))
    expect(window.location.hash).toBe('#plant-health')
    expect(h3s()).toEqual(['Pests', 'Diseases', 'Growing problems'])
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(viewButton('Garden')).toHaveFocus()
  })

  it('works by keyboard: Tab to a button, Enter or Space to pick it', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health')
    viewButton('Garden').focus()
    await user.tab()
    expect(viewButton('Hydroponics')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(viewButton('Hydroponics')).toHaveAttribute('aria-pressed', 'true')
    await user.tab({ shift: true })
    await user.keyboard(' ')
    expect(viewButton('Garden')).toHaveAttribute('aria-pressed', 'true')
  })

  it('does nothing when the pressed view is pressed again', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health')
    const before = window.history.length
    await user.click(viewButton('Garden'))
    expect(window.location.hash).toBe('#plant-health')
    expect(window.history.length).toBe(before)
  })

  it('follows Back and Forward between views, moving focus to the page heading', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', gardenStorage())
    await user.click(viewButton('Hydroponics'))
    expect(window.location.hash).toBe('#plant-health/hydroponics')

    window.history.back()
    await waitFor(() => expect(viewButton('Garden')).toHaveAttribute('aria-pressed', 'true'))
    expect(h3s()).toEqual(['Pests', 'Diseases', 'Growing problems'])
    expect(screen.getByRole('heading', { level: 2, name: 'Plant health' })).toHaveFocus()
    expect(document.title).toBe('Plant health – Garden planner')

    window.history.forward()
    await waitFor(() => expect(viewButton('Hydroponics')).toHaveAttribute('aria-pressed', 'true'))
    expect(screen.getByRole('heading', { level: 2, name: 'Plant health' })).toHaveFocus()
  })

  it('keeps the garden filter choice when switching views and back', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', gardenStorage())
    await user.click(screen.getByRole('checkbox', { name: 'Only show plants in my garden' }))
    await user.click(viewButton('Hydroponics'))
    await user.click(viewButton('Garden'))
    expect(screen.getByRole('checkbox', { name: 'Only show plants in my garden' })).not.toBeChecked()
  })

  it('does not bring back an old filter announcement after switching views', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', gardenStorage())
    await user.click(screen.getByRole('checkbox', { name: 'Only show plants in my garden' }))
    expect(screen.getByRole('status')).toHaveTextContent(/^Showing \d+ problems/)
    await user.click(viewButton('Hydroponics'))
    await user.click(viewButton('Garden'))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('has no axe violations in either view', async () => {
    const user = userEvent.setup()
    renderAt('#plant-health', gardenStorage())
    expect(await axeViolations()).toEqual([])
    await user.click(viewButton('Hydroponics'))
    expect(await axeViolations()).toEqual([])
  })
})

describe('Plant health: Hydroponics view problems', () => {
  it('lists every problem alphabetically, with no Affects line', () => {
    renderHydroView()
    const section = screen.getByRole('region', { name: 'Hydroponic problems' })
    const names = Array.from(section.querySelectorAll('.problem-name'), (el) => el.textContent)
    expect(names).toEqual(HYDRO_PROBLEMS.map((p) => p.name))
    expect(names).toHaveLength(20)
    expect(names[0]).toBe('Algae')
    expect(names.slice(-2)).toEqual(['White crust', 'Whiteflies'])
    expect(section.querySelector('.problem-affects')).toBeNull()
    expect(section).not.toHaveTextContent('Affects')
  })

  it('starts collapsed, and opening a problem shows its signs and what to do', async () => {
    const user = userEvent.setup()
    renderHydroView()
    const details = detailsFor('Algae')
    expect(details).not.toHaveAttribute('open')
    const body = within(details)
    expect(body.getByText('Green-tinted water.')).not.toBeVisible()

    await user.click(details.querySelector('summary')!)
    expect(details).toHaveAttribute('open')
    expect(body.getByRole('heading', { level: 4, name: 'Signs' })).toBeVisible()
    expect(body.getByRole('heading', { level: 4, name: 'What to do' })).toBeVisible()
    expect(body.getByText('Green-tinted water.')).toBeVisible()
    expect(
      body.getByText('Algae competes with plants for nutrients and oxygen, so don’t ignore it.'),
    ).toBeVisible()
    // No photo for Algae (mocked): a placeholder in the summary, nothing large in the body.
    expect(details.querySelector('summary .plant-photo-placeholder')).not.toBeNull()
    expect(details.querySelector('img')).toBeNull()
  })

  it('shows a problem’s photo, small in the summary and large when open', async () => {
    const user = userEvent.setup()
    renderHydroView()
    const details = detailsFor('Root rot')
    const summary = details.querySelector('summary')!
    const small = summary.querySelector('img')
    expect(small).toHaveAttribute('src', '/photos/root-rot.jpg')
    expect(small).toHaveAttribute('alt', '')

    await user.click(summary)
    const large = details.querySelector('.problem-photo-large')
    expect(large).toHaveAttribute('src', '/photos/root-rot.jpg')
    expect(large).toHaveAttribute('width', '160')
    expect(large).toBeVisible()
    // Not a CC BY photo, so no credit.
    expect(details.querySelector('figcaption')).toBeNull()
  })

  it('credits a CC BY photo under the large photo when its row is open', async () => {
    const user = userEvent.setup()
    renderHydroView()
    const details = detailsFor('Downy mildew')
    await user.click(details.querySelector('summary')!)
    const caption = details.querySelector('figcaption')
    expect(caption).toHaveTextContent(
      'Photo: Wanpen Srichart, Department of Agriculture, Thailand (PaDIL), CC BY 3.0 AU, cropped',
    )
    expect(caption).toBeVisible()
    expect(
      within(caption!).getByRole('link', {
        name: 'Wanpen Srichart, Department of Agriculture, Thailand (PaDIL)',
      }),
    ).toHaveAttribute(
      'href',
      'https://commons.wikimedia.org/wiki/File:Pseudoperonospora_cubensis_host_symptones.jpg',
    )
    expect(within(caption!).getByRole('link', { name: 'CC BY 3.0 AU' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by/3.0/au/',
    )
    expect(
      within(details).getByRole('img', {
        name: 'A cucumber leaf with angular yellow patches between the veins.',
      }),
    ).toBeVisible()
    expect(await axeViolations()).toEqual([])
  })
})

describe('Plant health: Hydroponics view accessibility', () => {
  it('has no axe violations with rows closed and open', async () => {
    const user = userEvent.setup()
    renderHydroView()
    expect(await axeViolations()).toEqual([])
    await user.click(detailsFor('Algae').querySelector('summary')!)
    await user.click(detailsFor('Root rot').querySelector('summary')!)
    await user.click(detailsFor('Downy mildew').querySelector('summary')!)
    expect(await axeViolations()).toEqual([])
  })
})
