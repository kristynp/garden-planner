// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import type { Perennial } from './lib/perennials'
import { defaultState, saveState, STORAGE_KEY, type AppState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

const ROSE: Perennial = {
  id: 'perennial-custom-rose',
  name: 'Rose',
  notes: 'Feed in spring.',
  care: [
    { action: 'prune', relativeTo: 'lastFrost', weeks: { from: -4, to: -2 }, detail: 'above an outward bud' },
    {
      action: 'mulch',
      relativeTo: 'firstFrost',
      weeks: { from: 0, to: 2 },
      everyYears: { from: 2, to: 3 },
      detail: 'over the graft',
    },
  ],
}

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

function renderSetup(extra: Partial<AppState> = {}): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    {
      ...defaultState(),
      fertilize: FERTILIZE_OFF,
      settings: { lastFrost: '2027-05-05', firstFrost: '2027-10-07' },
      ...extra,
    },
    storage,
  )
  window.history.replaceState(null, '', '#setup')
  render(<App storage={storage} today="2027-01-10" />)
  return storage
}

function table(): HTMLElement {
  return screen.getByRole('table', { name: 'Perennials' })
}

function addButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Add your own perennial' })
}

function perennialForm(name: string): HTMLElement {
  return screen.getByRole('form', { name })
}

function field(form: HTMLElement, task: number, label: string): HTMLElement {
  return within(form).getByRole(/Action|Timed from/.test(label) ? 'combobox' : 'textbox', {
    name: `Care task ${task} ${label}`,
  })
}

const EVERY = 'Every how many years (optional)'
const DETAIL = 'Detail (optional)'

function message(): HTMLElement {
  return screen.getByTestId('custom-perennial-message')
}

type User = ReturnType<typeof userEvent.setup>

/** Fills in Rose's two tasks: the first row is there, the second is added. */
async function fillRose(user: User, form: HTMLElement) {
  await user.type(within(form).getByRole('textbox', { name: 'Name' }), 'Rose')
  await user.selectOptions(field(form, 1, 'Action'), 'Prune')
  await user.type(field(form, 1, 'Earliest'), '-4')
  await user.type(field(form, 1, 'Latest'), '-2')
  await user.type(field(form, 1, DETAIL), 'above an outward bud')
  await user.click(within(form).getByRole('button', { name: 'Add care task' }))
  await user.selectOptions(field(form, 2, 'Action'), 'Mulch')
  await user.selectOptions(field(form, 2, 'Timed from'), 'First fall frost')
  await user.type(field(form, 2, 'Earliest'), '0')
  await user.type(field(form, 2, 'Latest'), '2')
  await user.type(field(form, 2, EVERY), '2–3')
  await user.type(field(form, 2, DETAIL), 'over the graft')
  await user.type(within(form).getByRole('textbox', { name: 'Notes (optional)' }), 'Feed in spring.')
}

describe('adding your own perennial', () => {
  it('adds a tagged perennial with two tasks that can be ticked, and its tasks join the plan', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    const add = addButton()
    expect(add).toHaveAttribute('aria-expanded', 'false')
    await user.click(add)
    expect(add).toHaveAttribute('aria-expanded', 'true')
    const form = perennialForm('Add your own perennial')
    expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveFocus()
    // One task row to start, with the hints on its fields.
    expect(within(form).getAllByRole('group', { name: /^Care task \d$/ })).toHaveLength(1)
    expect(field(form, 1, 'Earliest')).toHaveAccessibleDescription(
      expect.stringContaining('minus means before it'),
    )
    expect(field(form, 1, 'Earliest')).toHaveAccessibleDescription(
      expect.stringContaining('Fall tasks show once a first fall frost date is set.'),
    )
    expect(field(form, 1, EVERY)).toHaveAccessibleDescription(
      expect.stringContaining('leave it blank for a yearly task'),
    )

    await fillRose(user, form)
    await user.click(within(form).getByRole('button', { name: 'Save new perennial' }))

    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    const header = within(table()).getByRole('rowheader', { name: 'Rose' })
    expect(header).toHaveTextContent('Your plant')
    expect(header.querySelector('.plant-photo-placeholder')).not.toBeNull()
    // Alphabetical among the built-ins: right after Potentilla.
    const names = within(table())
      .getAllByRole('rowheader')
      .map((h) => h.getAttribute('aria-labelledby'))
    expect(names.indexOf('perennial-name-perennial-custom-rose')).toBe(
      names.indexOf('perennial-name-perennial-potentilla') + 1,
    )
    const box = screen.getByRole('checkbox', { name: 'In my garden Rose' })
    expect(box).toHaveFocus()
    expect(box).not.toBeChecked()
    await waitFor(() => expect(message()).toHaveTextContent('Added Rose to the perennials.'))
    expect(stored(storage).customPerennials).toEqual([ROSE])
    expect(stored(storage).perennialIds).toEqual([])

    // Its Care list works like a built-in's.
    await user.click(within(header).getByRole('button', { name: 'Care for Rose' }))
    expect(screen.getByRole('list', { name: 'Care for Rose' })).toHaveTextContent(
      'Mulch (over the graft, every 2–3 years): from the first fall frost to 2 weeks after',
    )

    await user.click(box)
    expect(stored(storage).perennialIds).toEqual(['perennial-custom-rose'])
    await goToPage(user, 'My plan')
    const schedule = screen.getByRole('region', { name: 'Plant schedule' })
    expect(within(schedule).getByRole('status')).toHaveTextContent(
      '2 perennial care tasks for 1 perennial.',
    )
    const april = screen.getByRole('table', { name: 'April 2027' })
    const prune = within(april).getByRole('rowheader', { name: 'Rose: Prune, Perennial care' })
    expect(prune.closest('tr')).toHaveTextContent('Apr 7 – Apr 21')
    await user.click(within(prune).getByRole('button', { name: 'Tips for Rose' }))
    expect(within(prune).getByText('Above an outward bud. Feed in spring.')).toBeVisible()
    const october = screen.getByRole('table', { name: 'October 2027' })
    expect(
      within(october).getByRole('rowheader', {
        name: 'Rose: Mulch (over the graft, every 2–3 years), Perennial care',
      }),
    ).toBeInTheDocument()

    await goToPage(user, 'Notes')
    expect(screen.getByText('Rose')).toBeInTheDocument()
  })

  it('closes the form on Cancel without adding, with focus back on the button', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    await user.click(addButton())
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Peony')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(addButton()).toHaveFocus()
    expect(stored(storage).customPerennials).toEqual([])
  })
})

describe('form errors', () => {
  it('shows each error as text tied to its field, announced, with focus on the first', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    await user.click(addButton())
    const form = perennialForm('Add your own perennial')
    const name = within(form).getByRole('textbox', { name: 'Name' })
    const save = within(form).getByRole('button', { name: 'Save new perennial' })

    // No tasks and no name.
    await user.click(within(form).getByRole('button', { name: 'Remove care task 1' }))
    const nameError = form.querySelector('#custom-perennial-add-name-error')
    expect(nameError).toHaveAttribute('aria-live', 'polite')
    expect(nameError).toBeEmptyDOMElement()
    await user.click(save)
    expect(name).toHaveFocus()
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription('Enter a name for the perennial.')
    const tasksError = within(form).getByText('Add at least one care task.')
    expect(tasksError).toHaveAttribute('aria-live', 'polite')
    const addTask = within(form).getByRole('button', { name: 'Add care task' })
    expect(addTask).toHaveAccessibleDescription('Add at least one care task.')

    // A built-in's name is taken.
    await user.type(name, 'lilac')
    expect(name).not.toHaveAttribute('aria-invalid')
    await user.click(save)
    expect(name).toHaveAccessibleDescription('There’s already a perennial named Lilac.')
    await user.clear(name)
    await user.type(name, 'Peony')
    await user.click(save)
    expect(addTask).toHaveFocus()

    // Bad weeks.
    await user.click(addTask)
    expect(within(form).queryByText('Add at least one care task.')).not.toBeInTheDocument()
    const earliest = field(form, 1, 'Earliest')
    const latest = field(form, 1, 'Latest')
    await user.type(earliest, 'soon')
    await user.type(latest, '2')
    await user.click(save)
    expect(earliest).toHaveFocus()
    expect(earliest).toHaveAttribute('aria-invalid', 'true')
    expect(latest).toHaveAttribute('aria-invalid', 'true')
    expect(earliest).toHaveAccessibleDescription(
      expect.stringContaining('Cut back: enter whole numbers of weeks from -26 to 26.'),
    )
    expect(form.querySelector('#custom-perennial-add-t1-weeks-error')).toHaveAttribute('aria-live', 'polite')
    await user.clear(earliest)
    expect(earliest).not.toHaveAttribute('aria-invalid')
    await user.type(earliest, '3')
    await user.click(save)
    expect(earliest).toHaveAccessibleDescription(
      expect.stringContaining('the earliest week has to be on or before the latest'),
    )
    await user.clear(earliest)
    await user.type(earliest, '1')

    // A repeated action, and a how-often it can't read.
    await user.click(within(form).getByRole('button', { name: 'Add care task' }))
    const action2 = field(form, 2, 'Action')
    await user.selectOptions(action2, 'Cut back')
    await user.type(field(form, 2, 'Earliest'), '4')
    await user.type(field(form, 2, 'Latest'), '6')
    await user.type(field(form, 2, EVERY), 'often')
    await user.click(save)
    expect(action2).toHaveFocus()
    expect(action2).toHaveAttribute('aria-invalid', 'true')
    expect(action2).toHaveAccessibleDescription(
      'Cut back is already used by another task. Choose a different action, or remove this task.',
    )
    expect(field(form, 2, EVERY)).toHaveAccessibleDescription(
      expect.stringContaining('Cut back: enter how many years, such as 3 or 3–5'),
    )
    expect(field(form, 1, 'Action')).not.toHaveAttribute('aria-invalid')

    await user.selectOptions(action2, 'Divide')
    expect(action2).not.toHaveAttribute('aria-invalid')
    await user.clear(field(form, 2, EVERY))
    await user.type(field(form, 2, EVERY), '3-5')
    await user.click(save)
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(stored(storage).customPerennials).toEqual([
      {
        id: 'perennial-custom-peony',
        name: 'Peony',
        notes: '',
        care: [
          { action: 'cutBack', relativeTo: 'lastFrost', weeks: { from: 1, to: 2 } },
          { action: 'divide', relativeTo: 'lastFrost', weeks: { from: 4, to: 6 }, everyYears: { from: 3, to: 5 } },
        ],
      },
    ])
  })
})

describe('task rows', () => {
  it('adds rows with the next unused action, and moves focus sensibly when one is removed', async () => {
    const user = userEvent.setup()
    renderSetup()
    await user.click(addButton())
    const form = perennialForm('Add your own perennial')
    const addTask = () => within(form).getByRole('button', { name: 'Add care task' })

    expect(field(form, 1, 'Action')).toHaveValue('cutBack')
    await user.click(addTask())
    expect(field(form, 2, 'Action')).toHaveFocus()
    expect(field(form, 2, 'Action')).toHaveValue('prune')
    await user.click(addTask())
    expect(field(form, 3, 'Action')).toHaveValue('divide')
    await user.type(field(form, 3, DETAIL), 'third')

    // Removing the middle row focuses the next one, which is now task 2.
    await user.click(within(form).getByRole('button', { name: 'Remove care task 2' }))
    expect(within(form).getAllByRole('group', { name: /^Care task \d$/ })).toHaveLength(2)
    expect(field(form, 2, 'Action')).toHaveFocus()
    expect(field(form, 2, 'Action')).toHaveValue('divide')
    expect(field(form, 2, DETAIL)).toHaveValue('third')
    // Removing the last row focuses the one before it.
    await user.click(within(form).getByRole('button', { name: 'Remove care task 2' }))
    expect(field(form, 1, 'Action')).toHaveFocus()
    // Removing the only row focuses Add care task.
    await user.click(within(form).getByRole('button', { name: 'Remove care task 1' }))
    expect(addTask()).toHaveFocus()

    // One row per action at most: Add care task goes once all six are there.
    for (let i = 0; i < 6; i += 1) await user.click(addTask())
    expect(within(form).getAllByRole('group', { name: /^Care task \d$/ })).toHaveLength(6)
    expect(within(form).queryByRole('button', { name: 'Add care task' })).not.toBeInTheDocument()
    expect(field(form, 6, 'Action')).toHaveFocus()
    expect(field(form, 6, 'Action')).toHaveValue('water')
  })
})

describe('editing your own perennial', () => {
  it('opens the same form filled in, and saves changes in place', async () => {
    const user = userEvent.setup()
    const storage = renderSetup({
      customPerennials: [ROSE],
      perennialIds: ['perennial-custom-rose'],
      done: ['perennial-custom-rose-prune-2027'],
    })
    await user.click(screen.getByRole('button', { name: 'Edit Rose' }))
    const form = perennialForm('Edit Rose')
    const name = within(form).getByRole('textbox', { name: 'Name' })
    expect(name).toHaveFocus()
    expect(name).toHaveValue('Rose')
    expect(field(form, 1, 'Action')).toHaveValue('prune')
    expect(field(form, 1, 'Earliest')).toHaveValue('-4')
    expect(field(form, 2, 'Timed from')).toHaveValue('firstFrost')
    expect(field(form, 2, EVERY)).toHaveValue('2–3')
    expect(within(form).getByRole('textbox', { name: 'Notes (optional)' })).toHaveValue('Feed in spring.')

    await user.clear(name)
    await user.type(name, 'Climbing rose')
    await user.click(within(form).getByRole('button', { name: 'Remove care task 2' }))
    await user.click(within(form).getByRole('button', { name: 'Save Rose' }))

    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Climbing rose' })).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Saved Climbing rose.'))
    const saved = stored(storage)
    expect(saved.customPerennials).toEqual([{ ...ROSE, name: 'Climbing rose', care: [ROSE.care[0]] }])
    // Same id, so the choice and done task stay.
    expect(saved.perennialIds).toEqual(['perennial-custom-rose'])
    expect(saved.done).toEqual(['perennial-custom-rose-prune-2027'])
    expect(screen.getByRole('checkbox', { name: 'In my garden Climbing rose' })).toBeChecked()
  })

  it('may keep its own name, and returns focus to Edit on Cancel', async () => {
    const user = userEvent.setup()
    renderSetup({ customPerennials: [ROSE] })
    const edit = screen.getByRole('button', { name: 'Edit Rose' })
    await user.click(edit)
    await user.click(within(perennialForm('Edit Rose')).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(edit).toHaveFocus()
    await user.click(edit)
    await user.click(within(perennialForm('Edit Rose')).getByRole('button', { name: 'Save Rose' }))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })
})

describe('deleting your own perennial', () => {
  it('asks first in place, then removes it with its choice, done tasks and notes', async () => {
    const user = userEvent.setup()
    const rose2: Perennial = { ...ROSE, id: 'perennial-custom-rose-2', name: 'Rose two' }
    const storage = renderSetup({
      customPerennials: [ROSE, rose2],
      perennialIds: ['perennial-lilac', 'perennial-custom-rose', 'perennial-custom-rose-2'],
      done: ['perennial-custom-rose-prune-2027', 'perennial-custom-rose-2-prune-2027', 'perennial-lilac-prune-2027'],
      notes: { '2027': { general: 'Hot', plants: { 'perennial-custom-rose': { worked: 'Yes', change: '' } } } },
    })
    const del = screen.getByRole('button', { name: 'Delete Rose' })
    await user.click(del)
    const question = screen.getByText(/^Delete Rose\?/)
    expect(question).toHaveFocus()
    expect(question).toHaveTextContent(
      'This also removes it from your plan, along with its done tasks and its notes from every year.',
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(del).toHaveFocus()
    expect(stored(storage).customPerennials).toEqual([ROSE, rose2])

    await user.click(del)
    await user.click(screen.getByRole('button', { name: 'Yes, delete Rose' }))
    expect(within(table()).queryByRole('rowheader', { name: 'Rose' })).not.toBeInTheDocument()
    expect(addButton()).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Deleted Rose.'))
    const saved = stored(storage)
    expect(saved.customPerennials).toEqual([rose2])
    expect(saved.perennialIds).toEqual(['perennial-lilac', 'perennial-custom-rose-2'])
    expect(saved.done).toEqual(['perennial-custom-rose-2-prune-2027', 'perennial-lilac-prune-2027'])
    expect(saved.notes).toEqual({ '2027': { general: 'Hot', plants: {} } })
  })
})

describe('keyboard', () => {
  it('adds a perennial and ticks it with the keyboard alone', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    addButton().focus()
    await user.keyboard('{Enter}')
    const form = perennialForm('Add your own perennial')
    expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveFocus()
    await user.keyboard('Peony')
    const order = [
      field(form, 1, 'Action'),
      field(form, 1, 'Timed from'),
      field(form, 1, 'Earliest'),
      field(form, 1, 'Latest'),
      field(form, 1, EVERY),
      field(form, 1, DETAIL),
      within(form).getByRole('button', { name: 'Remove care task 1' }),
      within(form).getByRole('button', { name: 'Add care task' }),
      within(form).getByRole('textbox', { name: 'Notes (optional)' }),
      within(form).getByRole('button', { name: 'Save new perennial' }),
      within(form).getByRole('button', { name: 'Cancel' }),
    ]
    for (const element of order) {
      await user.tab()
      expect(element).toHaveFocus()
    }

    field(form, 1, 'Earliest').focus()
    await user.keyboard('-2')
    await user.tab()
    await user.keyboard('0{Enter}')
    const box = screen.getByRole('checkbox', { name: 'In my garden Peony' })
    expect(box).toHaveFocus()
    await user.keyboard(' ')
    expect(box).toBeChecked()
    expect(stored(storage).perennialIds).toEqual(['perennial-custom-peony'])
    // Its Edit and Delete sit in its name cell, just before its checkbox.
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Delete Peony' })).toHaveFocus()
  })
})

describe('accessibility', () => {
  it('has no axe violations with the form open and showing errors', async () => {
    const user = userEvent.setup()
    renderSetup()
    await user.click(addButton())
    const form = perennialForm('Add your own perennial')
    await user.click(within(form).getByRole('button', { name: 'Add care task' }))
    await user.type(field(form, 1, 'Earliest'), 'x')
    await user.selectOptions(field(form, 2, 'Action'), 'Cut back')
    await user.type(field(form, 2, EVERY), '1')
    await user.click(within(form).getByRole('button', { name: 'Save new perennial' }))
    expect(within(form).getAllByText(/Cut back/).length).toBeGreaterThan(0)
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with a custom perennial listed, being edited and asking to delete', async () => {
    const user = userEvent.setup()
    renderSetup({ customPerennials: [ROSE], perennialIds: ['perennial-custom-rose'] })
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Care for Rose' }))
    await user.click(screen.getByRole('button', { name: 'Edit Rose' }))
    await user.click(screen.getByRole('button', { name: 'Delete Rose' }))
    expect(await axeViolations()).toEqual([])
  })
})
