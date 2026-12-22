// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { PERENNIALS } from './lib/perennials'
import { defaultState, saveState, STORAGE_KEY, type AppState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
  setDate,
  storageWithoutFertilizing,
} from './test-utils'

// Lilac is pruned 3 to 6 weeks after the last frost: May 26 – Jun 16, 2027.
const FROSTS = { lastFrost: '2027-05-05', firstFrost: '2027-10-07' }
const TODAY = '2027-04-01'
const LILAC_TASK = 'Lilac: Prune, Perennial care'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

function storageWith(extra: Partial<AppState>): MemoryStorage {
  const storage = new MemoryStorage()
  saveState({ ...defaultState(), fertilize: FERTILIZE_OFF, ...extra }, storage)
  return storage
}

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

function perennialsTable(): HTMLElement {
  return screen.getByRole('table', { name: 'Perennials' })
}

function schedule(): HTMLElement {
  return screen.getByRole('region', { name: 'Plant schedule' })
}

describe('Perennials on Setup', () => {
  it('lists every perennial in a table, after the plants, with an In my garden checkbox each', () => {
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings.indexOf('Perennials')).toBe(headings.indexOf('Plants') + 1)
    const table = perennialsTable()
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Perennial',
      'In my garden',
    ])
    const boxes = within(table).getAllByRole('checkbox')
    expect(boxes.map((b) => b.getAttribute('aria-labelledby'))).toEqual(
      PERENNIALS.map((p) => `perennials-garden-col perennial-name-${p.id}`),
    )
    expect(within(table).getByRole('checkbox', { name: 'In my garden Lilac' })).not.toBeChecked()
    // Perennials aren't in the vegetable picker.
    const plants = screen.getByRole('table', { name: 'Plants' })
    expect(within(plants).queryByText('Lilac')).not.toBeInTheDocument()
    // Every built-in perennial has its own decorative photo, so none shows the placeholder.
    expect(table.querySelectorAll('img.plant-photo[alt=""]')).toHaveLength(PERENNIALS.length)
    expect(table.querySelector('.plant-photo-placeholder')).toBeNull()
  })

  it('saves a perennial when ticked, and its care tasks appear on the plan, tagged', async () => {
    const user = userEvent.setup()
    const storage = storageWithoutFertilizing()
    render(<App storage={storage} today={TODAY} />)
    setDate(/last spring frost/i, FROSTS.lastFrost)
    await user.click(screen.getByRole('checkbox', { name: 'In my garden Lilac' }))
    expect(stored(storage).perennialIds).toEqual(['perennial-lilac'])

    await goToPage(user, 'My plan')
    expect(within(schedule()).getByRole('status')).toHaveTextContent(
      '1 perennial care task for 1 perennial.',
    )
    const may = screen.getByRole('table', { name: 'May 2027' })
    const row = within(may).getByRole('rowheader', { name: LILAC_TASK })
    expect(row).toHaveTextContent('Lilac: Prune, Perennial care')
    expect(row.querySelector('.task-tag')).toHaveTextContent('Perennial care')
    expect(row.closest('tr')).toHaveTextContent('May 26 – Jun 16')
    // The task's detail, then the perennial's notes, are its tips.
    await user.click(within(row).getByRole('button', { name: 'Tips for Lilac' }))
    expect(within(row).getByText(/^Right after flowering\. Blooms on last year’s wood/)).toBeVisible()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'In my garden Lilac' }))
    expect(stored(storage).perennialIds).toEqual([])
  })

  it('opens and closes the Care list with the keyboard', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    const toggle = within(perennialsTable()).getByRole('button', { name: 'Care for Iris (bearded)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    if (!panel) throw new Error('no care panel')
    expect(panel).not.toBeVisible()

    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toBeVisible()
    expect(within(panel).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Deadhead (cut spent stalks low; keep the leaves): 4 to 8 weeks after last spring frost',
      'Divide (only if crowded, every 3–5 years): 6 to 10 weeks before first fall frost',
      'Cut back (only yellow or brown leaves): from the first fall frost to 3 weeks after',
    ])

    // The list is in its own row spanning the table, right after the perennial's row, so
    // it gets the full width; the checkbox stays in the perennial's row.
    const careRow = panel.closest('tr')
    const irisRow = within(perennialsTable()).getByRole('rowheader', { name: 'Iris (bearded)' }).closest('tr')
    expect(careRow?.previousElementSibling).toBe(irisRow)
    expect(panel.closest('td')).toHaveAttribute('colspan', '2')
    expect(within(irisRow!).getByRole('checkbox', { name: 'In my garden Iris (bearded)' })).toBeInTheDocument()
    expect(panel).toHaveAccessibleName('Care for Iris (bearded)')

    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panel).not.toBeVisible()
    expect(toggle).toHaveFocus()
  })

  it('has no axe violations with the Perennials section, a perennial ticked and Care open', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWith({ perennialIds: ['perennial-lilac'] })} today={TODAY} />)
    await user.click(within(perennialsTable()).getByRole('button', { name: 'Care for Lilac' }))
    expect(await axeViolations()).toEqual([])
  })
})

describe('Perennial care on the plan', () => {
  function renderPlan(extra: Partial<AppState> = {}) {
    const storage = storageWith({
      settings: FROSTS,
      selectedPlantIds: ['tomato'],
      perennialIds: ['perennial-lilac', 'perennial-iris'],
      ...extra,
    })
    render(<App storage={storage} today={TODAY} />)
    return storage
  }

  it('lists care tasks with the vegetables, and the summary counts both', () => {
    renderPlan()
    expect(within(schedule()).getByRole('status')).toHaveTextContent(
      '3 planting dates for 1 plant. 4 perennial care tasks for 2 perennials.',
    )
    const names = screen.getAllByRole('rowheader').map((h) => h.textContent)
    expect(names).toEqual([
      expect.stringMatching(/^Tomato: Start seeds indoors/),
      expect.stringMatching(/^Tomato: Begin hardening off/),
      expect.stringMatching(/^Tomato: Transplant outdoors/),
      expect.stringMatching(/^Lilac: Prune, Perennial care/),
      expect.stringMatching(/^Iris \(bearded\): Deadhead, Perennial care/),
      expect.stringMatching(/^Iris \(bearded\): Divide \(only if crowded, every 3–5 years\), Perennial care/),
      expect.stringMatching(/^Iris \(bearded\): Cut back, Perennial care/),
    ])
  })

  it('warns when fall care is skipped for lack of a first frost', () => {
    renderPlan({ settings: { lastFrost: FROSTS.lastFrost } })
    expect(within(schedule()).getByRole('status')).toHaveTextContent(
      'Fall care for Iris (bearded) skipped because no first fall frost date is set.',
    )
    expect(screen.queryByRole('rowheader', { name: /Divide/ })).not.toBeInTheDocument()
  })

  it('marks a care task done, saves it, and offers Undo', async () => {
    const user = userEvent.setup()
    const storage = renderPlan()
    await user.click(screen.getByRole('checkbox', { name: `Done ${LILAC_TASK}` }))
    expect(stored(storage).done).toEqual(['perennial-lilac-prune-2027'])
    expect(screen.queryByRole('rowheader', { name: LILAC_TASK })).not.toBeInTheDocument()
    expect(screen.getByText('Lilac: Prune marked done.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(stored(storage).done).toEqual([])
    expect(screen.getByRole('checkbox', { name: `Done ${LILAC_TASK}` })).toHaveFocus()
  })

  it('shows care chips in the month grid and the tasks in day details, with no axe violations', async () => {
    const user = userEvent.setup()
    renderPlan()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    // Today (April 1) is within the plan, so April shows first.
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(screen.getByRole('table', { name: 'May 2027' })).toBeInTheDocument()
    const day = screen.getByRole('button', { name: /^Wed, May 26, 2027/ })
    const chip = day.querySelector('.chip-perennialCare')
    // The action in words, with the tag for screen readers.
    expect(chip).toHaveTextContent('Lilac Prune, perennial care')
    expect(chip?.querySelector('.chip-step')).toHaveTextContent(/^Prune$/)
    expect(chip?.querySelector('.visually-hidden:last-child')).toHaveTextContent(', perennial care')
    expect(await axeViolations()).toEqual([])

    await user.click(day)
    const details = document.querySelector<HTMLElement>('.day-details')
    if (!details) throw new Error('no day details')
    expect(within(details).getByRole('rowheader', { name: LILAC_TASK })).toBeInTheDocument()
    await user.click(within(details).getByRole('checkbox', { name: `Done ${LILAC_TASK}` }))
    expect(day.querySelector('.chip-perennialCare')).toBeNull()
    expect(await axeViolations()).toEqual([])
  })

  it('shows care tasks in the week view, with no axe violations', async () => {
    const user = userEvent.setup()
    renderPlan({ view: 'week' })
    // Step forward to the week the lilac task opens (May 23 – 29).
    for (let i = 0; i < 20 && !screen.queryByRole('heading', { name: /May 23 – 29, 2027/ }); i++) {
      await user.click(screen.getByRole('button', { name: /^Next week/ }))
    }
    expect(screen.getByRole('rowheader', { name: LILAC_TASK })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('lists perennials on the Notes page, tagged', async () => {
    const user = userEvent.setup()
    renderPlan()
    await goToPage(user, 'Notes')
    const list = document.querySelector<HTMLElement>('.plant-notes-list')
    if (!list) throw new Error('no plant notes list')
    // Alphabetical with the vegetables; the tag is in words.
    expect(
      within(list)
        .getAllByRole('heading', { level: 4 })
        .map((h) => within(h).getByRole('button')),
    ).toEqual([
      screen.getByRole('button', { name: 'Iris (bearded), Perennial' }),
      screen.getByRole('button', { name: 'Lilac, Perennial' }),
      screen.getByRole('button', { name: 'Tomato' }),
    ])
    expect(await axeViolations()).toEqual([])
  })
})

describe('task tables on narrow screens', () => {
  const originalMatchMedia = window.matchMedia
  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  function narrowScreen() {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(max-width: 30rem)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  }

  it('drop the Dates column and put the dates under the task name, still a real table', async () => {
    narrowScreen()
    const storage = storageWith({
      settings: FROSTS,
      selectedPlantIds: ['tomato'],
      perennialIds: ['perennial-lilac'],
    })
    render(<App storage={storage} today={TODAY} />)
    const may = screen.getByRole('table', { name: 'May 2027' })
    expect(within(may).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Task',
      'Done',
    ])
    const row = within(may).getByRole('rowheader', { name: `${LILAC_TASK}, May 26 – Jun 16` })
    expect(row.querySelector('.task-dates-inline')).toHaveTextContent('May 26 – Jun 16')
    expect(within(row.closest('tr')!).getAllByRole('cell')).toHaveLength(1)
    expect(
      screen.getByRole('checkbox', { name: `Done ${LILAC_TASK}, May 26 – Jun 16` }),
    ).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('keep three columns on wider screens', () => {
    render(<App storage={storageWith({ settings: FROSTS, perennialIds: ['perennial-lilac'] })} today={TODAY} />)
    const may = screen.getByRole('table', { name: 'May 2027' })
    expect(within(may).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Task',
      'Dates',
      'Done',
    ])
    expect(may.querySelector('.task-dates-inline')).toBeNull()
  })
})
