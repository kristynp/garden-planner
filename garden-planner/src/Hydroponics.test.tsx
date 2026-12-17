// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { HYDRO_PROBLEMS } from './lib/hydroProblems'
import { defaultState, saveState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

// Only Root rot (no credit) and Downy mildew (a credited CC BY photo) have photos here,
// whatever files are in src/assets/hydro-problems, so the tests cover rows with and
// without a photo, and with and without a credit.
vi.mock('./lib/hydroProblemPhotos', () => ({
  hydroProblemPhotoUrl: (id: string) =>
    id === 'root-rot' || id === 'downy-mildew' ? `/photos/${id}.jpg` : undefined,
}))
// Garden problem photos never show on this page; mocked so no asset files are needed.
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

function detailsFor(name: string): HTMLDetailsElement {
  const details = screen.getByText(name, { selector: '.problem-name' }).closest('details')
  if (details === null) throw new Error(`No details for ${name}`)
  return details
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
  it('shows the five sections in order, with no filter checkbox', () => {
    renderHydroponics()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'My units',
      'Hydroponics notes',
      'Nutrient guide',
      'Routine care',
      'Problems',
    ])
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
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

  it('has a captioned table for each unit, low first, with column and row headers', () => {
    renderHydroponics()
    const tables = screen.getAllByRole('table')
    expect(tables.map((t) => t.querySelector('caption')?.textContent)).toEqual([
      'Low nutrient unit',
      'High nutrient unit',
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
    const low = screen.getByRole('table', { name: 'Low nutrient unit' })
    const high = screen.getByRole('table', { name: 'High nutrient unit' })
    expect(within(low).getAllByRole('rowheader')).toHaveLength(14)
    expect(within(high).getAllByRole('rowheader')).toHaveLength(7)
    expect(within(low).getByRole('rowheader', { name: 'Lettuce' })).toBeInTheDocument()
    expect(within(low).queryByRole('rowheader', { name: 'Tomato' })).not.toBeInTheDocument()
  })

  it('shows EC, PPM on both scales and pH for each plant', () => {
    renderHydroponics()
    const low = rowTexts(screen.getByRole('table', { name: 'Low nutrient unit' }))
    const high = rowTexts(screen.getByRole('table', { name: 'High nutrient unit' }))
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
    const low = screen.getByRole('table', { name: 'Low nutrient unit' })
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

describe('Hydroponics problems', () => {
  it('lists every problem alphabetically, with no Affects line', () => {
    renderHydroponics()
    const section = screen.getByRole('region', { name: 'Problems' })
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
    renderHydroponics()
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
    renderHydroponics()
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
    renderHydroponics()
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

describe('Hydroponics page accessibility', () => {
  it('has no axe violations with rows closed and open', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    expect(await axeViolations()).toEqual([])
    await user.click(detailsFor('Algae').querySelector('summary')!)
    await user.click(detailsFor('Root rot').querySelector('summary')!)
    await user.click(detailsFor('Downy mildew').querySelector('summary')!)
    expect(await axeViolations()).toEqual([])
  })
})
