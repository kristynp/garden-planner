// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import type { Notes } from './lib/notes'
import { defaultState, loadState, saveState, STORAGE_KEY, type StorageLike } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

const TODAY = '2026-12-07'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Storage for a user with a 2027 last frost, these plants and these notes. */
function notesStorage(plantIds: string[] = ['tomato'], notes: Notes = {}): MemoryStorage {
  const storage = new MemoryStorage()
  const state = defaultState()
  saveState(
    { ...state, settings: { lastFrost: '2027-05-05' }, selectedPlantIds: plantIds, notes },
    storage,
  )
  return storage
}

/** Renders the app straight on the Notes page. */
function renderNotes(storage: StorageLike = notesStorage()) {
  window.history.replaceState(null, '', '#notes')
  return render(<App storage={storage} today={TODAY} />)
}

function yearSelect(): HTMLSelectElement {
  return screen.getByRole('combobox', { name: 'Year' })
}

function headingLevels(): number[] {
  return screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)))
}

function expectHeadingsInOrder() {
  const levels = headingLevels()
  expect(levels[0]).toBe(1)
  levels.slice(1).forEach((level, i) => expect(level).toBeLessThanOrEqual(levels[i] + 1))
}

const HISTORY: Notes = {
  '2025': {
    general: 'Dry summer.',
    plants: { tomato: { worked: 'Mulch', change: '' } },
  },
  '2026': {
    general: 'Wet spring.\nLate frost.',
    plants: { tomato: { worked: 'Cages\nheld up', change: 'Start later' } },
  },
}

describe('Notes page navigation', () => {
  it('is in the nav after My plan, and switching to it focuses the heading and sets the title', async () => {
    const user = userEvent.setup()
    render(<App storage={notesStorage()} today={TODAY} />)
    const nav = screen.getByRole('navigation', { name: 'Pages' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Setup', 'My plan', 'Notes'])
    const notesLink = within(nav).getByRole('link', { name: 'Notes' })
    expect(notesLink).toHaveAttribute('href', '#notes')
    expect(notesLink).not.toHaveAttribute('aria-current')

    await goToPage(user, 'Notes')
    expect(notesLink).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'My plan' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { level: 2, name: 'Notes' })).toHaveFocus()
    expect(document.title).toBe('Notes – Garden planner')
    expect(screen.queryByRole('heading', { name: 'Planting schedule' })).not.toBeInTheDocument()
  })

  it('is never the default page', () => {
    render(<App storage={notesStorage()} today={TODAY} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
  })

  it('is not the default page before the plan is set up, even with notes saved', () => {
    const storage = new MemoryStorage()
    saveState(
      { ...defaultState(), notes: { '2026': { general: 'Mulch earlier.', plants: {} } } },
      storage,
    )
    render(<App storage={storage} today={TODAY} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Setup')
  })
})

describe('Notes page', () => {
  it('opens on the year of the last spring frost, or of today without one', () => {
    renderNotes()
    expect(yearSelect()).toHaveValue('2027')
    expect(screen.getByRole('textbox', { name: 'General notes for 2027' })).toBeInTheDocument()
    cleanup()

    renderNotes(new MemoryStorage())
    expect(yearSelect()).toHaveValue('2026')
    expect(screen.getByRole('textbox', { name: 'General notes for 2026' })).toBeInTheDocument()
  })

  it('says notes are saved in this browser', () => {
    renderNotes()
    expect(screen.getByText('Notes are saved in this browser as you type.')).toBeVisible()
  })

  it('keeps typed notes, with line breaks, across a remount', async () => {
    const user = userEvent.setup()
    const storage = notesStorage()
    const first = renderNotes(storage)
    await user.type(screen.getByRole('textbox', { name: 'General notes for 2027' }), 'Hot July')
    await user.type(
      screen.getByRole('textbox', { name: 'What worked for Tomato in 2027' }),
      'Cages{Enter}Mulch',
    )
    await user.type(
      screen.getByRole('textbox', { name: "What I'd do differently for Tomato in 2027" }),
      'Fewer plants',
    )
    first.unmount()

    expect(loadState(storage).notes).toEqual({
      '2027': {
        general: 'Hot July',
        plants: { tomato: { worked: 'Cages\nMulch', change: 'Fewer plants' } },
      },
    })
    renderNotes(storage)
    expect(screen.getByRole('textbox', { name: 'General notes for 2027' })).toHaveValue('Hot July')
    expect(screen.getByRole('textbox', { name: 'What worked for Tomato in 2027' })).toHaveValue(
      'Cages\nMulch',
    )
    expect(
      screen.getByRole('textbox', { name: "What I'd do differently for Tomato in 2027" }),
    ).toHaveValue('Fewer plants')
  })

  it('does not store notes that were typed and then cleared', async () => {
    const user = userEvent.setup()
    const storage = notesStorage()
    renderNotes(storage)
    const worked = screen.getByRole('textbox', { name: 'What worked for Tomato in 2027' })
    await user.type(worked, 'x')
    await user.clear(worked)
    // Still shown while being edited.
    expect(worked).toBeInTheDocument()
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as { notes: unknown }
    expect(saved.notes).toEqual({})
  })

  it('lists years with notes plus the current one, newest first, and switches between them', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato'], HISTORY))
    expect(within(yearSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual([
      '2027',
      '2026',
      '2025',
    ])
    expect(screen.getByRole('textbox', { name: 'What worked for Tomato in 2027' })).toHaveValue('')

    await user.selectOptions(yearSelect(), '2026')
    expect(screen.getByRole('textbox', { name: 'General notes for 2026' })).toHaveValue(
      'Wet spring.\nLate frost.',
    )
    expect(screen.getByRole('textbox', { name: 'What worked for Tomato in 2026' })).toHaveValue(
      'Cages\nheld up',
    )
    expect(
      screen.getByRole('textbox', { name: "What I'd do differently for Tomato in 2026" }),
    ).toHaveValue('Start later')
  })

  it('shows earlier years in a closed details element that opens to show the text', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato'], HISTORY))
    const plants = screen.getByRole('region', { name: 'Plants' })
    const summary = within(plants).getByText(/^Notes from earlier years \(2\)/)
    expect(summary.tagName).toBe('SUMMARY')
    expect(summary).toHaveAccessibleName('Notes from earlier years (2): Tomato')
    const details = summary.closest('details')
    if (!details) throw new Error('no details element')
    expect(details).not.toHaveAttribute('open')

    await user.click(summary)
    expect(details).toHaveAttribute('open')
    // Newest first.
    expect(within(details).getAllByRole('heading').map((h) => h.textContent)).toEqual([
      '2026',
      '2025',
    ])
    const text = within(details).getByText(/^Cages/)
    expect(text.textContent).toBe('Cages\nheld up')
    expect(text).toHaveClass('note-text')
    // A blank field from an earlier year isn't listed.
    expect(within(details).getAllByText('What worked')).toHaveLength(2)
    expect(within(details).getAllByText("What I'd do differently")).toHaveLength(1)

    const season = screen.getByRole('region', { name: 'Season notes' })
    const generalSummary = within(season).getByText(/^Notes from earlier years \(2\)/)
    await user.click(generalSummary)
    expect(within(season).getByText(/^Wet spring/).textContent).toBe('Wet spring.\nLate frost.')
  })

  it('shows no earlier notes for the earliest year', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato'], HISTORY))
    await user.selectOptions(yearSelect(), '2025')
    expect(screen.queryByText(/Notes from earlier years/)).not.toBeInTheDocument()
  })

  it('shows a plant that has notes that year even when it is no longer selected', () => {
    renderNotes(
      notesStorage(['tomato'], {
        '2027': { general: '', plants: { pea: { worked: 'Early sowing', change: '' } } },
      }),
    )
    expect(
      screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent),
    ).toEqual(['Pea', 'Tomato'])
    expect(screen.getByRole('textbox', { name: 'What worked for Pea in 2027' })).toHaveValue(
      'Early sowing',
    )
  })

  it('links to Setup when no plants are selected or noted', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage([]))
    const plants = screen.getByRole('region', { name: 'Plants' })
    expect(plants).toHaveTextContent('No plants chosen yet.')
    expect(within(plants).queryByRole('textbox')).not.toBeInTheDocument()
    const link = within(plants).getByRole('link', { name: 'Go to Setup' })
    expect(link).toHaveAttribute('href', '#setup')
    await user.click(link)
    expect(await screen.findByRole('heading', { level: 2, name: 'Setup' })).toHaveFocus()
  })

  it('gives every textarea a unique accessible name that starts with its visible label', () => {
    renderNotes(notesStorage(['tomato', 'pepper', 'garlic']))
    const boxes = screen.getAllByRole('textbox')
    expect(boxes).toHaveLength(7)
    const names = boxes.map((b) => {
      const label = document.querySelector(`label[for="${b.id}"]`)
      if (!label) throw new Error(`no visible label for ${b.id}`)
      return label.textContent ?? ''
    })
    expect(new Set(names).size).toBe(names.length)
    for (const [i, box] of boxes.entries()) expect(box).toHaveAccessibleName(names[i])
    expect(names).toContain('What worked for Garlic in 2027')
  })

  it('shows an error when saving fails, and clears it once saving works again', async () => {
    const user = userEvent.setup()
    let failing = false
    const inner = notesStorage()
    const storage: StorageLike = {
      getItem: (key) => inner.getItem(key),
      setItem: (key, value) => {
        if (failing) throw new Error('QuotaExceededError')
        inner.setItem(key, value)
      },
    }
    renderNotes(storage)
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()

    failing = true
    const general = screen.getByRole('textbox', { name: 'General notes for 2027' })
    await user.type(general, 'a')
    expect(status).toHaveTextContent("Couldn't save your notes in this browser.")

    failing = false
    await user.type(general, 'b')
    expect(status).toBeEmptyDOMElement()
    expect(loadState(inner).notes['2027'].general).toBe('ab')
  })

  it('keeps headings in order', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pea'], HISTORY))
    expectHeadingsInOrder()
    const outline = screen
      .getAllByRole('heading')
      .map((h) => `${h.tagName} ${h.textContent ?? ''}`)
    // Earlier years sit under their card (h4) or plant (h5), inside the closed details.
    expect(outline.slice(1)).toEqual([
      'H2 Notes',
      'H3 Season notes',
      'H4 2026',
      'H4 2025',
      'H3 Plants',
      'H4 Pea',
      'H4 Tomato',
      'H5 2026',
      'H5 2025',
      'H3 Back up and restore',
    ])
    for (const summary of screen.getAllByText(/^Notes from earlier years/)) await user.click(summary)
    expectHeadingsInOrder()
    expect(screen.getByRole('heading', { level: 3, name: 'Plants' })).toBeInTheDocument()
  })
})

describe('Notes page accessibility', () => {
  it('has no axe violations when empty', async () => {
    renderNotes(new MemoryStorage())
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with notes, with details closed and open', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pea'], HISTORY))
    expect(await axeViolations()).toEqual([])
    for (const summary of screen.getAllByText(/^Notes from earlier years/)) await user.click(summary)
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations while showing a save error', async () => {
    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked')
      },
    }
    renderNotes(failing)
    expect(screen.getByRole('status')).toHaveTextContent("Couldn't save")
    expect(await axeViolations()).toEqual([])
  })
})
