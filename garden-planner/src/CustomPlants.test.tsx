// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import type { Plant } from './lib/plants'
import { defaultState, saveState, STORAGE_KEY, type AppState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

const TOMATILLO: Plant = {
  id: 'custom-tomatillo',
  name: 'Tomatillo',
  feeding: 'heavy',
  startIndoors: { from: -8, to: -6 },
  transplant: { from: 1, to: 2 },
  notes: 'Needs two plants to fruit.',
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
  render(<App storage={storage} />)
  return storage
}

function pickerTable(): HTMLElement {
  return screen.getByRole('table', { name: 'Plants' })
}

function addButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Add your own plant' })
}

function plantForm(name: string): HTMLElement {
  return screen.getByRole('form', { name })
}

function weeks(form: HTMLElement, timing: string, end: 'Earliest' | 'Latest'): HTMLElement {
  return within(form).getByRole('textbox', { name: `${timing} ${end}` })
}

function message(): HTMLElement {
  return screen.getByTestId('custom-plant-message')
}

type User = ReturnType<typeof userEvent.setup>

async function fillTomatillo(user: User, form: HTMLElement) {
  await user.type(within(form).getByRole('textbox', { name: 'Name' }), 'Tomatillo')
  await user.selectOptions(within(form).getByRole('combobox', { name: 'Feeding' }), 'Heavy')
  await user.type(weeks(form, 'Start indoors', 'Earliest'), '-8')
  await user.type(weeks(form, 'Start indoors', 'Latest'), '-6')
  await user.type(weeks(form, 'Transplant', 'Earliest'), '1')
  await user.type(weeks(form, 'Transplant', 'Latest'), '2')
  await user.type(within(form).getByRole('textbox', { name: 'Notes (optional)' }), 'Two plants.')
}

describe('adding your own plant', () => {
  it('adds a tagged plant to the list that can be chosen and gets schedule steps', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    const add = addButton()
    expect(add).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('form')).not.toBeInTheDocument()

    await user.click(add)
    expect(add).toHaveAttribute('aria-expanded', 'true')
    const form = plantForm('Add your own plant')
    expect(within(form).getByRole('heading', { level: 4, name: 'Add your own plant' })).toBeInTheDocument()
    expect(within(form).getByRole('textbox', { name: 'Name' })).toHaveFocus()
    expect(within(form).getByRole('combobox', { name: 'Feeding' })).toHaveValue('moderate')
    // The minus-means-before hint describes each week field.
    expect(weeks(form, 'Start indoors', 'Earliest')).toHaveAccessibleDescription(
      expect.stringContaining('minus means before it'),
    )
    expect(weeks(form, 'Plant in fall', 'Latest')).toHaveAccessibleDescription(
      expect.stringContaining('(weeks from first fall frost)'),
    )

    await fillTomatillo(user, form)
    await user.click(within(form).getByRole('button', { name: 'Save new plant' }))

    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    const header = within(pickerTable()).getByRole('rowheader', { name: /^Tomatillo/ })
    expect(header).toHaveTextContent('Your plant')
    // Alphabetical among the built-ins: right before Tomato.
    const names = within(pickerTable())
      .getAllByRole('rowheader')
      .map((h) => h.querySelector('[id^="plant-name-"]')?.textContent)
    expect(names.indexOf('Tomatillo')).toBe(names.indexOf('Tomato') - 1)

    const spring = screen.getByRole('checkbox', { name: 'Spring Tomatillo' })
    expect(spring).toHaveFocus()
    expect(spring).not.toBeChecked()
    await waitFor(() => expect(message()).toHaveTextContent('Added Tomatillo to the plant list.'))
    expect(stored(storage).customPlants).toEqual([
      { ...TOMATILLO, notes: 'Two plants.' },
    ])

    await user.click(spring)
    expect(stored(storage).selectedPlantIds).toEqual(['custom-tomatillo'])
    await goToPage(user, 'My plan')
    const schedule = screen.getByRole('region', { name: 'Plant schedule' })
    expect(within(schedule).getByText(/3 planting dates for 1 plant/)).toBeInTheDocument()
    const rows = within(schedule).getAllByRole('row').map((r) => r.textContent ?? '')
    expect(rows.some((t) => t.includes('Tomatillo: Start seeds indoors'))).toBe(true)
    expect(rows.some((t) => t.includes('Tomatillo: Begin hardening off'))).toBe(true)
    expect(rows.some((t) => t.includes('Tomatillo: Transplant outdoors'))).toBe(true)
  })

  it('adds a fall-only plant with its Fall checkbox', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    await user.click(addButton())
    const form = plantForm('Add your own plant')
    await user.type(within(form).getByRole('textbox', { name: 'Name' }), 'Crocus')
    await user.type(weeks(form, 'Plant in fall', 'Earliest'), '-4')
    await user.type(weeks(form, 'Plant in fall', 'Latest'), '0')
    await user.click(within(form).getByRole('button', { name: 'Save new plant' }))
    expect(screen.getByRole('checkbox', { name: 'Fall Crocus' })).toHaveFocus()
    expect(stored(storage).customPlants).toEqual([
      { id: 'custom-crocus', name: 'Crocus', feeding: 'moderate', fallPlant: { from: -4, to: 0 } },
    ])
  })

  it('closes the form on Cancel without adding, with focus back on the button', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    await user.click(addButton())
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Okra')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(addButton()).toHaveFocus()
    expect(stored(storage).customPlants).toEqual([])
  })
})

describe('form errors', () => {
  it('shows each error as text tied to its field, in a live region, with focus on the first', async () => {
    const user = userEvent.setup()
    renderSetup()
    await user.click(addButton())
    const form = plantForm('Add your own plant')
    const name = within(form).getByRole('textbox', { name: 'Name' })
    const save = within(form).getByRole('button', { name: 'Save new plant' })

    // Every error's container is there before any error, so its text is announced.
    const nameError = form.querySelector('#custom-plant-add-name-error')
    expect(nameError).toHaveAttribute('aria-live', 'polite')
    expect(nameError).toBeEmptyDOMElement()

    await user.click(save)
    expect(nameError).toHaveTextContent('Enter a name for the plant.')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription('Enter a name for the plant.')
    expect(name).toHaveFocus()
    // The timings are checked too.
    expect(within(form).getByText('Fill in at least one timing.')).toHaveAttribute('aria-live', 'polite')

    // Typing clears the name's error.
    await user.type(name, 'Tomato')
    expect(nameError).toBeEmptyDOMElement()
    expect(name).not.toHaveAttribute('aria-invalid')

    await user.click(save)
    expect(name).toHaveAccessibleDescription('There’s already a plant named Tomato.')
    await user.clear(name)
    await user.type(name, 'Okra')

    const earliest = weeks(form, 'Direct sow', 'Earliest')
    await user.type(earliest, '2')
    await user.click(save)
    const latest = weeks(form, 'Direct sow', 'Latest')
    expect(earliest).toHaveFocus()
    expect(earliest).toHaveAttribute('aria-invalid', 'true')
    expect(latest).toHaveAttribute('aria-invalid', 'true')
    expect(earliest).toHaveAccessibleDescription(
      expect.stringContaining('Direct sow: enter both weeks, or leave both empty.'),
    )

    await user.type(latest, '1')
    expect(latest).not.toHaveAttribute('aria-invalid')
    await user.click(save)
    expect(latest).toHaveAccessibleDescription(
      expect.stringContaining('the earliest week has to be on or before the latest'),
    )
  })

  it('shows an error for week text it can’t read, instead of dropping the timing', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    await user.click(addButton())
    const form = plantForm('Add your own plant')
    await user.type(within(form).getByRole('textbox', { name: 'Name' }), 'Okra')
    await user.type(weeks(form, 'Direct sow', 'Earliest'), '1')
    await user.type(weeks(form, 'Direct sow', 'Latest'), '2')
    const earliest = weeks(form, 'Transplant', 'Earliest')
    await user.type(earliest, 'early')
    await user.type(weeks(form, 'Transplant', 'Latest'), '3')
    // The text stays as typed, so the user sees what's wrong.
    expect(earliest).toHaveValue('early')
    await user.click(within(form).getByRole('button', { name: 'Save new plant' }))
    expect(earliest).toHaveFocus()
    expect(earliest).toHaveAccessibleDescription(
      expect.stringContaining('Transplant: enter whole numbers of weeks from -26 to 26.'),
    )
    expect(stored(storage).customPlants).toEqual([])
  })

  it('accepts a typographic minus, as in the hint', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    await user.click(addButton())
    const form = plantForm('Add your own plant')
    await user.type(within(form).getByRole('textbox', { name: 'Name' }), 'Okra')
    await user.type(weeks(form, 'Direct sow', 'Earliest'), '\u22128')
    await user.type(weeks(form, 'Direct sow', 'Latest'), '\u22126')
    await user.click(within(form).getByRole('button', { name: 'Save new plant' }))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(stored(storage).customPlants).toEqual([
      { id: 'custom-okra', name: 'Okra', feeding: 'moderate', directSow: { from: -8, to: -6 } },
    ])
  })

  it('asks for transplant weeks when seeds start indoors', async () => {
    const user = userEvent.setup()
    renderSetup()
    await user.click(addButton())
    const form = plantForm('Add your own plant')
    await user.type(within(form).getByRole('textbox', { name: 'Name' }), 'Okra')
    await user.type(weeks(form, 'Start indoors', 'Earliest'), '-6')
    await user.type(weeks(form, 'Start indoors', 'Latest'), '-4')
    await user.click(within(form).getByRole('button', { name: 'Save new plant' }))
    const transplant = weeks(form, 'Transplant', 'Earliest')
    expect(transplant).toHaveFocus()
    expect(transplant).toHaveAccessibleDescription(expect.stringContaining('Add Transplant weeks'))
  })
})

describe('editing your own plant', () => {
  it('opens the same form filled in, and saves changes in place', async () => {
    const user = userEvent.setup()
    const storage = renderSetup({
      customPlants: [TOMATILLO],
      selectedPlantIds: ['custom-tomatillo'],
      done: ['custom-tomatillo-startIndoors-2027'],
    })
    await user.click(screen.getByRole('button', { name: 'Edit Tomatillo' }))
    const form = plantForm('Edit Tomatillo')
    const name = within(form).getByRole('textbox', { name: 'Name' })
    expect(name).toHaveFocus()
    expect(name).toHaveValue('Tomatillo')
    expect(weeks(form, 'Start indoors', 'Earliest')).toHaveValue('-8')
    expect(within(form).getByRole('textbox', { name: 'Notes (optional)' })).toHaveValue(
      'Needs two plants to fruit.',
    )

    await user.clear(name)
    await user.type(name, 'Husk tomato')
    await user.click(within(form).getByRole('button', { name: 'Save Tomatillo' }))

    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Husk tomato' })).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Saved Husk tomato.'))
    const saved = stored(storage)
    expect(saved.customPlants).toEqual([{ ...TOMATILLO, name: 'Husk tomato' }])
    // Same id, so the choice and done task stay.
    expect(saved.selectedPlantIds).toEqual(['custom-tomatillo'])
    expect(saved.done).toEqual(['custom-tomatillo-startIndoors-2027'])
    expect(screen.getByRole('checkbox', { name: 'Spring Husk tomato' })).toBeChecked()
  })

  it('returns focus to Edit on Cancel', async () => {
    const user = userEvent.setup()
    renderSetup({ customPlants: [TOMATILLO] })
    const edit = screen.getByRole('button', { name: 'Edit Tomatillo' })
    await user.click(edit)
    await user.click(within(plantForm('Edit Tomatillo')).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
    expect(edit).toHaveFocus()
  })
})

describe('deleting your own plant', () => {
  it('asks first in place, then removes it with its choices, done tasks and notes', async () => {
    const user = userEvent.setup()
    const storage = renderSetup({
      customPlants: [TOMATILLO],
      selectedPlantIds: ['tomato', 'custom-tomatillo'],
      done: ['custom-tomatillo-startIndoors-2027', 'tomato-startIndoors-2027'],
      notes: { '2027': { general: 'Hot', plants: { 'custom-tomatillo': { worked: 'Yes', change: '' } } } },
    })
    const del = screen.getByRole('button', { name: 'Delete Tomatillo' })
    await user.click(del)
    const question = screen.getByText(/^Delete Tomatillo\?/)
    expect(question).toHaveFocus()
    expect(question).toHaveTextContent(
      'This also removes it from your plan, along with its done tasks and its notes from every year.',
    )
    // Nothing is gone yet; Cancel keeps it and returns focus.
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(del).toHaveFocus()
    expect(stored(storage).customPlants).toEqual([TOMATILLO])

    await user.click(del)
    await user.click(screen.getByRole('button', { name: 'Yes, delete Tomatillo' }))
    expect(within(pickerTable()).queryByRole('rowheader', { name: /Tomatillo/ })).not.toBeInTheDocument()
    expect(addButton()).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Deleted Tomatillo.'))
    const saved = stored(storage)
    expect(saved.customPlants).toEqual([])
    expect(saved.selectedPlantIds).toEqual(['tomato'])
    expect(saved.done).toEqual(['tomato-startIndoors-2027'])
    expect(saved.notes).toEqual({ '2027': { general: 'Hot', plants: {} } })
  })
})

describe('keyboard', () => {
  it('adds a plant and picks it with the keyboard alone', async () => {
    const user = userEvent.setup()
    const storage = renderSetup()
    addButton().focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
    await user.keyboard('Okra')
    await user.tab()
    expect(screen.getByRole('combobox', { name: 'Feeding' })).toHaveFocus()
    // Tab order: each timing's Earliest then Latest, in form order.
    const form = plantForm('Add your own plant')
    const order = ['Start indoors', 'Transplant', 'Direct sow', 'Plant in fall'].flatMap((t) => [
      weeks(form, t, 'Earliest'),
      weeks(form, t, 'Latest'),
    ])
    for (const field of order) {
      await user.tab()
      expect(field).toHaveFocus()
    }
    await user.tab()
    expect(within(form).getByRole('textbox', { name: 'Notes (optional)' })).toHaveFocus()
    await user.tab()
    expect(within(form).getByRole('button', { name: 'Save new plant' })).toHaveFocus()

    weeks(form, 'Direct sow', 'Earliest').focus()
    await user.keyboard('1')
    await user.tab()
    await user.keyboard('3{Enter}')
    const spring = screen.getByRole('checkbox', { name: 'Spring Okra' })
    expect(spring).toHaveFocus()
    await user.keyboard(' ')
    expect(spring).toBeChecked()
    expect(stored(storage).selectedPlantIds).toEqual(['custom-okra'])
    // The plant's Edit and Delete sit in its name cell, just before its checkboxes.
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Delete Okra' })).toHaveFocus()
  })
})

describe('accessibility', () => {
  it('has no axe violations with the add form open', async () => {
    const user = userEvent.setup()
    renderSetup()
    await user.click(addButton())
    await user.click(screen.getByRole('button', { name: 'Save new plant' }))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with a custom plant listed, being edited and asking to delete', async () => {
    const user = userEvent.setup()
    renderSetup({ customPlants: [TOMATILLO], selectedPlantIds: ['custom-tomatillo'] })
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Edit Tomatillo' }))
    await user.click(screen.getByRole('button', { name: 'Delete Tomatillo' }))
    expect(await axeViolations()).toEqual([])
  })
})

describe('everywhere else in the garden', () => {
  it('shows the plant by name in the plan, with its tips, and on the Notes page', async () => {
    const user = userEvent.setup()
    renderSetup({ customPlants: [TOMATILLO], selectedPlantIds: ['custom-tomatillo'] })
    await goToPage(user, 'My plan')
    const schedule = screen.getByRole('region', { name: 'Plant schedule' })
    expect(within(schedule).getAllByText('Tomatillo').length).toBeGreaterThan(0)
    expect(within(schedule).getAllByRole('button', { name: /Tips.*Tomatillo/ }).length).toBeGreaterThan(0)
    await goToPage(user, 'Notes')
    expect(screen.getByText('Tomatillo')).toBeInTheDocument()
  })
})
