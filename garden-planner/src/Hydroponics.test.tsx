// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultState, saveState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

// No photos, so the Plant health view reached by the link doesn't depend on asset files.
vi.mock('./lib/hydroProblemPhotos', () => ({ hydroProblemPhotoUrl: () => undefined }))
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

/** Storage for a user with a plan (so My plan is the default page). */
function planStorage(): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    { ...defaultState(), settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] },
    storage,
  )
  return storage
}

function renderHydroponics() {
  window.history.replaceState(null, '', '#hydroponics')
  return render(<App storage={new MemoryStorage()} today={TODAY} />)
}

/** A table's rows as arrays of cell text (header row included). */
function rowTexts(table: HTMLElement): string[][] {
  return within(table)
    .getAllByRole('row')
    .map((row) => Array.from(row.children, (cell) => cell.textContent ?? ''))
}

describe('Hydroponics page navigation', () => {
  it('is last in the nav, and switching to it focuses the heading and sets the title', async () => {
    const user = userEvent.setup()
    render(<App storage={planStorage()} today={TODAY} />)
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Setup',
      'My plan',
      'Notes',
      'Plant health',
      'Hydroponics',
    ])
    const link = within(nav).getByRole('link', { name: 'Hydroponics' })
    expect(link).toHaveAttribute('href', '#hydroponics')
    expect(link).not.toHaveAttribute('aria-current')

    await goToPage(user, 'Hydroponics')
    expect(link).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { level: 2, name: 'Hydroponics' })).toHaveFocus()
    expect(document.title).toBe('Hydroponics – Garden planner')
  })

  it('is never the default page', () => {
    render(<App storage={planStorage()} today={TODAY} />)
    expect(screen.getByRole('heading', { level: 2, name: 'My plan' })).toBeInTheDocument()
    cleanup()
    render(<App storage={new MemoryStorage()} today={TODAY} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Setup' })).toBeInTheDocument()
  })
})

describe('Hydroponics page content', () => {
  it('shows the four sections in order, with no filter checkbox and no problems list', () => {
    renderHydroponics()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'My units',
      'Hydroponics notes',
      'Nutrient guide',
      'Routine care',
    ])
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(document.querySelector('.problem-list')).toBeNull()
  })

  it('links to the hydroponic problems on Plant health, and following it shows that view', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    const link = screen.getByRole('link', { name: 'hydroponic problems on the Plant health page' })
    expect(link).toHaveAttribute('href', '#plant-health/hydroponics')
    expect(link.closest('p')).toHaveTextContent('See hydroponic problems on the Plant health page.')

    await user.click(link)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Plant health' })
    expect(heading).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Hydroponics' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.title).toBe('Plant health: Hydroponics – Garden planner')
  })

  it('has no axe violations', async () => {
    renderHydroponics()
    expect(await axeViolations()).toEqual([])
  })

  it('shows the intro and the seedling note around the tables', () => {
    renderHydroponics()
    const guide = screen.getByRole('region', { name: 'Nutrient guide' })
    expect(
      within(guide).getByText(
        'Starting points for nutrient strength and pH. Plants vary, so adjust based on how they look.',
      ),
    ).toBeInTheDocument()
    expect(
      within(guide).getByText('Seedlings and young plants do best at the low end of a range.'),
    ).toBeInTheDocument()
  })

  it('has a captioned table for each group of plants, low first, with column and row headers', () => {
    renderHydroponics()
    const tables = screen.getAllByRole('table')
    expect(tables.map((t) => t.querySelector('caption')?.textContent)).toEqual([
      'Low nutrient plants',
      'High nutrient plants',
    ])
    for (const table of tables) {
      expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
        'Plant',
        'EC (mS/cm)',
        'PPM (500 scale)',
        'PPM (700 scale)',
        'pH',
      ])
      for (const th of within(table).getAllByRole('columnheader')) {
        expect(th).toHaveAttribute('scope', 'col')
      }
      for (const th of within(table).getAllByRole('rowheader')) {
        expect(th).toHaveAttribute('scope', 'row')
      }
    }
    const low = screen.getByRole('table', { name: 'Low nutrient plants' })
    const high = screen.getByRole('table', { name: 'High nutrient plants' })
    expect(within(low).getAllByRole('rowheader')).toHaveLength(14)
    expect(within(high).getAllByRole('rowheader')).toHaveLength(7)
    expect(within(low).getByRole('rowheader', { name: 'Lettuce' })).toBeInTheDocument()
    expect(within(low).queryByRole('rowheader', { name: 'Tomato' })).not.toBeInTheDocument()
  })

  it('shows EC, PPM on both scales and pH for each plant', () => {
    renderHydroponics()
    const low = rowTexts(screen.getByRole('table', { name: 'Low nutrient plants' }))
    const high = rowTexts(screen.getByRole('table', { name: 'High nutrient plants' }))
    expect(low[0]).toEqual(['Plant', 'EC (mS/cm)', 'PPM (500 scale)', 'PPM (700 scale)', 'pH'])
    expect(low[1]).toEqual(['Arugula', '0.8–1.2', '400–600', '560–840', '6.0–6.5'])
    expect(low).toContainEqual(['Lettuce', '0.8–1.2', '400–600', '560–840', '5.5–6.5'])
    expect(low).toContainEqual(['Peas', '0.8–1.8', '400–900', '560–1260', '6.0–7.0'])
    expect(low).toContainEqual(['Thyme', '1.0–1.6', '500–800', '700–1120', '5.5–7.0'])
    expect(high).toContainEqual(['Tomato', '2.0–3.5', '1000–1750', '1400–2450', '5.5–6.5'])
    expect(high).toContainEqual(['Cucumber', '1.7–2.5', '850–1250', '1190–1750', '5.5–6.0'])
  })

  it('labels each value cell with its column, for the stacked narrow-screen layout', () => {
    renderHydroponics()
    const low = screen.getByRole('table', { name: 'Low nutrient plants' })
    const lettuce = within(low).getByRole('rowheader', { name: 'Lettuce' }).closest('tr')!
    expect(
      Array.from(lettuce.querySelectorAll('td'), (td) => td.getAttribute('data-label')),
    ).toEqual(['EC (mS/cm)', 'PPM (500 scale)', 'PPM (700 scale)', 'pH'])
  })

  it('lists the routine care steps', () => {
    renderHydroponics()
    const care = screen.getByRole('region', { name: 'Routine care' })
    expect(within(care).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Check the water level every day or two, and top off with plain water.',
      'Check EC and pH every few days.',
      'Change the nutrient solution every 2 to 3 weeks.',
      'Clean the reservoir and pump between crops.',
    ])
  })
})
