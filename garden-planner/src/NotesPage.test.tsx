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

type User = ReturnType<typeof userEvent.setup>

/** A plant's row button on the Notes page. */
function plantButton(name: string): HTMLElement {
  return screen.getByRole('button', { name })
}

/** Expands a plant's row (it must be collapsed) so its note fields show. */
async function expandPlant(user: User, name: string) {
  const button = plantButton(name)
  expect(button).toHaveAttribute('aria-expanded', 'false')
  await user.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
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
    expect(links.map((l) => l.textContent)).toEqual([
      'Setup',
      'My plan',
      'Notes',
      'Plant health',
      'Hydroponics',
    ])
    const notesLink = within(nav).getByRole('link', { name: 'Notes' })
    expect(notesLink).toHaveAttribute('href', '#notes')
    expect(notesLink).not.toHaveAttribute('aria-current')

    await goToPage(user, 'Notes')
    expect(notesLink).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'My plan' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { level: 2, name: 'Notes' })).toHaveFocus()
    expect(document.title).toBe('Notes – Garden planner')
    expect(screen.queryByRole('heading', { name: 'Plant schedule' })).not.toBeInTheDocument()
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
    await expandPlant(user, 'Tomato')
    await user.type(
      screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' }),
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
    await expandPlant(user, 'Tomato')
    expect(screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' })).toHaveValue(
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
    await expandPlant(user, 'Tomato')
    const worked = screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' })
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
    await expandPlant(user, 'Tomato')
    expect(screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' })).toHaveValue('')

    await user.selectOptions(yearSelect(), '2026')
    await expandPlant(user, 'Tomato')
    expect(screen.getByRole('textbox', { name: 'General notes for 2026' })).toHaveValue(
      'Wet spring.\nLate frost.',
    )
    expect(screen.getByRole('textbox', { name: 'Notes for Tomato in 2026' })).toHaveValue(
      'Cages\nheld up',
    )
    expect(
      screen.getByRole('textbox', { name: "What I'd do differently for Tomato in 2026" }),
    ).toHaveValue('Start later')
  })

  it('shows earlier years in a closed details element that opens to show the text', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato'], HISTORY))
    await expandPlant(user, 'Tomato')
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
    expect(within(details).getAllByText('Notes')).toHaveLength(2)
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

  it('shows a plant that has notes that year even when it is no longer selected', async () => {
    const user = userEvent.setup()
    renderNotes(
      notesStorage(['tomato'], {
        '2027': { general: '', plants: { pea: { worked: 'Early sowing', change: '' } } },
      }),
    )
    const plantHeadings = screen.getAllByRole('heading', { level: 4 })
    expect(plantHeadings).toHaveLength(2)
    expect(plantHeadings[0]).toHaveAccessibleName('Pea')
    expect(plantHeadings[1]).toHaveAccessibleName('Tomato')
    await expandPlant(user, 'Pea')
    expect(screen.getByRole('textbox', { name: 'Notes for Pea in 2027' })).toHaveValue(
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

  it('gives every textarea a unique accessible name that starts with its visible label', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pepper', 'garlic']))
    for (const name of ['Tomato', 'Pepper', 'Garlic']) await expandPlant(user, name)
    const boxes = screen.getAllByRole('textbox')
    expect(boxes).toHaveLength(7)
    const names = boxes.map((b) => {
      const label = document.querySelector(`label[for="${b.id}"]`)
      if (!label) throw new Error(`no visible label for ${b.id}`)
      return label.textContent ?? ''
    })
    expect(new Set(names).size).toBe(names.length)
    for (const [i, box] of boxes.entries()) expect(box).toHaveAccessibleName(names[i])
    expect(names).toContain('Notes for Garlic in 2027')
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
    const expectOutline = (expected: string[]) => {
      const headings = screen.getAllByRole('heading').slice(1)
      expect(headings.map((h) => h.tagName)).toEqual(expected.map((e) => e.split(' ')[0]))
      // Accessible names, not text: a plant heading's name is the plant name alone.
      for (const [i, h] of headings.entries()) {
        expect(h).toHaveAccessibleName(expected[i].slice(expected[i].indexOf(' ') + 1))
      }
    }
    // Earlier years sit under their card (h4) or plant (h5), inside closed details; a
    // plant's are in its collapsed panel, so they're hidden until it's expanded.
    expectOutline([
      'H2 Notes',
      'H3 Season notes',
      'H4 2026',
      'H4 2025',
      'H3 Plants',
      'H4 Pea',
      'H4 Tomato',
    ])
    await expandPlant(user, 'Pea')
    await expandPlant(user, 'Tomato')
    expectOutline([
      'H2 Notes',
      'H3 Season notes',
      'H4 2026',
      'H4 2025',
      'H3 Plants',
      'H4 Pea',
      'H4 Tomato',
      'H5 2026',
      'H5 2025',
    ])
    for (const summary of screen.getAllByText(/^Notes from earlier years/)) await user.click(summary)
    expectHeadingsInOrder()
    expect(screen.getByRole('heading', { level: 3, name: 'Plants' })).toBeInTheDocument()
  })
})

describe('Notes page plant rows', () => {
  it('start collapsed, with the note fields hidden and the panel tied to the button', () => {
    renderNotes(notesStorage(['tomato', 'pea']))
    for (const name of ['Pea', 'Tomato']) {
      const button = plantButton(name)
      expect(button).toHaveAttribute('aria-expanded', 'false')
      const panel = document.getElementById(button.getAttribute('aria-controls') ?? '')
      if (!panel) throw new Error(`no panel for ${name}`)
      expect(panel).not.toBeVisible()
      // The button sits inside the plant's heading.
      expect(button.closest('h4')).toHaveAccessibleName(name)
    }
    expect(screen.getAllByRole('textbox')).toHaveLength(1) // just the season notes
  })

  it('expand and collapse on click, keeping focus on the button', async () => {
    const user = userEvent.setup()
    renderNotes()
    const button = plantButton('Tomato')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveFocus()
    const worked = screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' })
    expect(worked).toBeVisible()
    expect(
      screen.getByRole('textbox', { name: "What I'd do differently for Tomato in 2027" }),
    ).toBeVisible()

    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
    expect(worked).not.toBeVisible()
  })

  it('toggle with Enter and Space from the keyboard', async () => {
    const user = userEvent.setup()
    renderNotes()
    const button = plantButton('Tomato')
    button.focus()
    await user.keyboard('{Enter}')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' })).toBeVisible()
    await user.keyboard(' ')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard(' ')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Enter}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('can be open several at once', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pea', 'garlic']))
    await expandPlant(user, 'Tomato')
    await expandPlant(user, 'Garlic')
    expect(plantButton('Tomato')).toHaveAttribute('aria-expanded', 'true')
    expect(plantButton('Pea')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Notes for Garlic in 2027' })).toBeVisible()
    expect(
      screen.queryByRole('textbox', { name: 'Notes for Pea in 2027' }),
    ).not.toBeInTheDocument()
  })

  it('show "No notes yet" or a snippet of the note, as the button description', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pea'], HISTORY))
    expect(plantButton('Pea')).toHaveAccessibleDescription('No notes yet')
    expect(plantButton('Tomato')).toHaveAccessibleDescription('No notes yet, 2 earlier years')

    await user.selectOptions(yearSelect(), '2026')
    const tomato = plantButton('Tomato')
    expect(tomato).toHaveAccessibleDescription('Notes: Cages held up, 1 earlier year')
    // The status is shown, not only read out, beside the button rather than in its name.
    const status = document.getElementById(tomato.getAttribute('aria-describedby') ?? '')
    expect(status).toHaveTextContent('Notes: Cages held up, 1 earlier year')
    expect(status).toBeVisible()
    expect(tomato).not.toContainElement(status)
  })

  it('update the snippet as you type', async () => {
    const user = userEvent.setup()
    renderNotes()
    await expandPlant(user, 'Tomato')
    const button = plantButton('Tomato')
    const change = screen.getByRole('textbox', {
      name: "What I'd do differently for Tomato in 2027",
    })
    await user.type(change, 'Stake')
    expect(button).toHaveAccessibleDescription('Notes: Stake')
    await user.type(
      screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' }),
      'Mulch{Enter}early',
    )
    expect(button).toHaveAccessibleDescription('Notes: Mulch early')
    await user.clear(change)
    await user.clear(screen.getByRole('textbox', { name: 'Notes for Tomato in 2027' }))
    expect(button).toHaveAccessibleDescription('No notes yet')
  })

  it('collapse when the year changes', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pea'], HISTORY))
    await expandPlant(user, 'Tomato')
    await expandPlant(user, 'Pea')
    await user.selectOptions(yearSelect(), '2026')
    expect(plantButton('Tomato')).toHaveAttribute('aria-expanded', 'false')
    expect(plantButton('Pea')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
  })
})

describe('Notes page accessibility', () => {
  it('has no axe violations when empty', async () => {
    renderNotes(new MemoryStorage())
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with notes, with rows collapsed and expanded and details open', async () => {
    const user = userEvent.setup()
    renderNotes(notesStorage(['tomato', 'pea'], HISTORY))
    expect(await axeViolations()).toEqual([])
    await expandPlant(user, 'Pea')
    await expandPlant(user, 'Tomato')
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
