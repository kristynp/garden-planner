// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { sanitizeHydroponics, type HydroponicsState } from './lib/hydroponics'
import { emptySlots, slotIndex, type GrowUnit } from './lib/hydroUnits'
import { defaultState, loadState, saveState, type StorageLike } from './lib/storage'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

// No photos, whatever files are in src/assets, so these tests don't depend on assets.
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

type User = ReturnType<typeof userEvent.setup>

function storageWithUnits(units: GrowUnit[]): MemoryStorage {
  const storage = new MemoryStorage()
  const hydroponics: HydroponicsState = { units, plants: [], notes: '' }
  saveState({ ...defaultState(), hydroponics }, storage)
  return storage
}

function makeUnit(id: string, name: string, levels: number, slotsPerLevel: number): GrowUnit {
  return { id, name, nutrient: 'any', levels, slotsPerLevel, slots: emptySlots({ levels, slotsPerLevel }) }
}

function renderHydroponics(storage: StorageLike = new MemoryStorage()) {
  window.history.replaceState(null, '', '#hydroponics')
  return render(<App storage={storage} today={TODAY} />)
}

function unitsSection(): HTMLElement {
  return screen.getByRole('region', { name: 'My units' })
}

function toggle(name: string): HTMLElement {
  return within(unitsSection()).getByRole('button', { name })
}

function message(): HTMLElement {
  return screen.getByTestId('hydro-units-message')
}

/** Fills in the unit form inside `scope` and submits it with Enter, by keyboard only. */
async function fillUnitForm(
  user: User,
  scope: HTMLElement,
  fields: { name?: string; nutrient?: string; levels?: string; slots?: string },
) {
  const box = within(scope)
  if (fields.name !== undefined) {
    await user.clear(box.getByRole('textbox', { name: 'Name' }))
    if (fields.name !== '') await user.type(box.getByRole('textbox', { name: 'Name' }), fields.name)
  }
  if (fields.nutrient !== undefined) {
    await user.selectOptions(box.getByRole('combobox', { name: 'Nutrient strength' }), fields.nutrient)
  }
  if (fields.levels !== undefined) {
    await user.clear(box.getByRole('spinbutton', { name: /^Levels/ }))
    if (fields.levels !== '') await user.type(box.getByRole('spinbutton', { name: /^Levels/ }), fields.levels)
  }
  if (fields.slots !== undefined) {
    await user.clear(box.getByRole('spinbutton', { name: /^Slots per level/ }))
    if (fields.slots !== '') {
      await user.type(box.getByRole('spinbutton', { name: /^Slots per level/ }), fields.slots)
    }
  }
}

describe('A new user’s units', () => {
  it('starts with no units, a short sentence and the add form', async () => {
    renderHydroponics()
    const section = within(unitsSection())
    expect(section.getByText('Set up your hydroponic units to plan what grows in each slot.')).toBeInTheDocument()
    expect(section.queryAllByRole('heading', { level: 4 })).toHaveLength(0)
    expect(section.getByRole('textbox', { name: 'Name' })).toBeInTheDocument()
    expect(section.getByRole('combobox', { name: 'Nutrient strength' })).toHaveDisplayValue('Mixed or not sure')
    expect(
      within(section.getByRole('combobox', { name: 'Nutrient strength' }))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Low', 'High', 'Mixed or not sure'])
    expect(section.getByRole('spinbutton', { name: 'Levels (1–12)' })).toBeInTheDocument()
    expect(section.getByRole('spinbutton', { name: 'Slots per level (1–12)' })).toBeInTheDocument()
    // No Cancel: the form is the only thing here.
    expect(section.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('adds a unit by keyboard, focusing its toggle, announcing it and saving it', async () => {
    const user = userEvent.setup()
    const storage = new MemoryStorage()
    renderHydroponics(storage)
    await fillUnitForm(user, unitsSection(), { name: 'Kitchen tower', nutrient: 'Low', levels: '3', slots: '4' })
    await user.keyboard('{Enter}')

    expect(toggle('Kitchen tower')).toHaveFocus()
    expect(toggle('Kitchen tower')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('0 of 12 slots planted')).toBeInTheDocument()
    expect(screen.getAllByRole('combobox', { name: /^Kitchen tower Level \d Slot \d$/ })).toHaveLength(12)
    expect(screen.getByRole('combobox', { name: 'Kitchen tower Level 3 Slot 4' })).toBeInTheDocument()
    await waitFor(() => expect(message()).toHaveTextContent('Added Kitchen tower.'))
    expect(loadState(storage).hydroponics.units).toEqual([
      { id: 'u1', name: 'Kitchen tower', nutrient: 'low', levels: 3, slotsPerLevel: 4, slots: emptySlots({ levels: 3, slotsPerLevel: 4 }) },
    ])

    // The form is now behind a collapsed "Add a unit" button.
    expect(screen.queryByText(/^Set up your hydroponic units/)).not.toBeInTheDocument()
    const add = toggle('Add a unit')
    expect(add).toHaveAttribute('aria-expanded', 'false')
    expect(within(unitsSection()).queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('shows each error under its field and focuses the first one', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await fillUnitForm(user, unitsSection(), { levels: '13' })
    await user.click(screen.getByRole('button', { name: 'Add unit' }))

    const name = screen.getByRole('textbox', { name: 'Name' })
    const levels = screen.getByRole('spinbutton', { name: /^Levels/ })
    const slots = screen.getByRole('spinbutton', { name: /^Slots per level/ })
    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription('Enter a name for the unit.')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(levels).toHaveAccessibleDescription('Enter a number of levels from 1 to 12.')
    expect(slots).toHaveAccessibleDescription('Enter a number of slots per level from 1 to 12.')
    expect(await axeViolations()).toEqual([])

    // Typing a name clears its error; the next submit focuses Levels.
    await user.type(name, 'Tower')
    expect(name).not.toHaveAttribute('aria-invalid')
    expect(name).not.toHaveAccessibleDescription()
    await user.click(screen.getByRole('button', { name: 'Add unit' }))
    expect(levels).toHaveFocus()
    expect(within(unitsSection()).queryAllByRole('heading', { level: 4 })).toHaveLength(0)
  })
})

describe('Adding another unit', () => {
  it('opens the form from Add a unit, refuses a duplicate name, and Cancel returns focus', async () => {
    const user = userEvent.setup()
    renderHydroponics(storageWithUnits([makeUnit('u1', 'Tower', 2, 2)]))
    const add = toggle('Add a unit')
    await user.click(add)
    expect(add).toHaveAttribute('aria-expanded', 'true')
    const form = document.getElementById(add.getAttribute('aria-controls') ?? '')
    expect(form).not.toBeNull()
    await fillUnitForm(user, form!, { name: ' tower ', levels: '2', slots: '2' })
    await user.keyboard('{Enter}')
    expect(within(form!).getByRole('textbox', { name: 'Name' })).toHaveAccessibleDescription(
      'You already have a unit named Tower.',
    )

    await user.click(within(form!).getByRole('button', { name: 'Cancel' }))
    expect(add).toHaveFocus()
    expect(add).toHaveAttribute('aria-expanded', 'false')
  })

  it('reads out an error when Enter is pressed in the field that’s wrong', async () => {
    const user = userEvent.setup()
    renderHydroponics(storageWithUnits([makeUnit('u1', 'Tower', 2, 2)]))
    await user.click(toggle('Add a unit'))
    await fillUnitForm(user, unitsSection(), { levels: '2', slots: '2', name: 'TOWER' })
    const name = within(unitsSection()).getByRole('textbox', { name: 'Name' })
    await user.click(name)
    await user.keyboard('{Enter}')

    // Focus doesn't move, so the error is announced by its live region.
    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription('You already have a unit named Tower.')
    const error = document.getElementById(name.getAttribute('aria-describedby') ?? '')
    expect(error).toHaveTextContent('You already have a unit named Tower.')
    expect(error).toHaveAttribute('aria-live', 'polite')

    // The same for a number field: only Slots per level is wrong, and focus stays there.
    await user.clear(name)
    await user.type(name, 'Shelf')
    const slots = within(unitsSection()).getByRole('spinbutton', { name: /^Slots per level/ })
    await user.clear(slots)
    await user.type(slots, '13{Enter}')
    expect(slots).toHaveFocus()
    const slotsError = document.getElementById(slots.getAttribute('aria-describedby') ?? '')
    expect(slotsError).toHaveAttribute('aria-live', 'polite')
    expect(slotsError).toHaveTextContent('Enter a number of slots per level from 1 to 12.')
  })

  it('adds a second unit after the first', async () => {
    const user = userEvent.setup()
    renderHydroponics(storageWithUnits([makeUnit('u1', 'Tower', 2, 2)]))
    await user.click(toggle('Add a unit'))
    await fillUnitForm(user, unitsSection(), { name: 'Shelf', levels: '1', slots: '12' })
    await user.keyboard('{Enter}')
    expect(toggle('Shelf')).toHaveFocus()
    expect(
      within(unitsSection())
        .getAllByRole('heading', { level: 4 })
        .map((h) => h.textContent),
    ).toEqual(['▾Tower', '▾Shelf'])
  })

  it('lays out a unit of more than 6 slots per level with a label on each slot, no column row', () => {
    renderHydroponics(storageWithUnits([makeUnit('u1', 'Shelf', 1, 12), makeUnit('u2', 'Tower', 2, 3)]))
    const shelf = toggle('Shelf').closest('.hydro-unit')!
    const tower = toggle('Tower').closest('.hydro-unit')!
    expect(shelf).toHaveClass('hydro-unit-wrap')
    expect(shelf.querySelector('.hydro-columns')).toBeNull()
    expect(tower).not.toHaveClass('hydro-unit-wrap')
    expect(Array.from(tower.querySelectorAll('.hydro-columns > *'), (c) => c.textContent)).toEqual([
      'Slot 1',
      'Slot 2',
      'Slot 3',
    ])
    expect(screen.getByRole('combobox', { name: 'Shelf Level 1 Slot 12' })).toBeInTheDocument()
  })
})

describe('Editing a unit', () => {
  /** Two 6×6 units from an older save, with plants placed in the low one. */
  function existingStorage(): MemoryStorage {
    const six = { levels: 6, slotsPerLevel: 6 }
    const low = emptySlots(six)
    low[slotIndex(six, 1, 1)] = { kind: 'catalog', id: 'basil' }
    low[slotIndex(six, 5, 2)] = { kind: 'catalog', id: 'mint' }
    low[slotIndex(six, 2, 6)] = { kind: 'catalog', id: 'kale' }
    return storageWithUnits(sanitizeHydroponics({ units: { low, high: [] } }).units)
  }

  it('saves directly when no planted slot is lost, moving focus to the toggle', async () => {
    const user = userEvent.setup()
    const storage = existingStorage()
    renderHydroponics(storage)
    await user.click(screen.getByRole('button', { name: 'Edit Low nutrient unit' }))
    const name = screen.getByRole('textbox', { name: 'Name' })
    expect(name).toHaveFocus()
    expect(name).toHaveValue('Low nutrient unit')
    expect(screen.getByRole('combobox', { name: 'Nutrient strength' })).toHaveDisplayValue('Low')
    expect(screen.getByRole('spinbutton', { name: /^Levels/ })).toHaveValue(6)
    expect(await axeViolations()).toEqual([])

    await fillUnitForm(user, unitsSection(), { name: 'Herbs', nutrient: 'Mixed or not sure', levels: '7' })
    await user.click(screen.getByRole('button', { name: 'Save Low nutrient unit' }))

    expect(toggle('Herbs')).toHaveFocus()
    expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Herbs Level 5 Slot 2' })).toHaveDisplayValue('Mint')
    expect(screen.getByRole('combobox', { name: 'Herbs Level 7 Slot 1' })).toHaveValue('')
    expect(screen.getByText('3 of 42 slots planted')).toBeInTheDocument()
    await waitFor(() => expect(message()).toHaveTextContent('Saved Herbs.'))
    expect(loadState(storage).hydroponics.units[0]).toMatchObject({ name: 'Herbs', nutrient: 'any', levels: 7 })
  })

  it('asks before a smaller size empties planted slots; Keep editing goes back to the form', async () => {
    const user = userEvent.setup()
    const storage = existingStorage()
    renderHydroponics(storage)
    await user.click(screen.getByRole('button', { name: 'Edit Low nutrient unit' }))
    await fillUnitForm(user, unitsSection(), { levels: '4', slots: '5' })
    await user.keyboard('{Enter}')

    // Mint (level 5) and kale (slot 6) are outside 4 levels of 5 slots.
    const question = screen.getByText(
      '2 planted slots are outside the new size and will be emptied. Save anyway?',
    )
    expect(question).toHaveFocus()
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.queryByText(/outside the new size/)).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
    expect(screen.getByRole('spinbutton', { name: /^Levels/ })).toHaveValue(4)
    expect(loadState(storage).hydroponics.units[0].levels).toBe(6)

    await user.click(screen.getByRole('button', { name: 'Save Low nutrient unit' }))
    await user.click(screen.getByRole('button', { name: 'Yes, save Low nutrient unit' }))
    expect(toggle('Low nutrient unit')).toHaveFocus()
    expect(screen.getByText('1 of 20 slots planted')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Low nutrient unit Level 1 Slot 1' })).toHaveDisplayValue('Basil')
    expect(screen.queryByRole('combobox', { name: 'Low nutrient unit Level 5 Slot 2' })).not.toBeInTheDocument()
    expect(loadState(storage).hydroponics.units[0]).toMatchObject({ levels: 4, slotsPerLevel: 5 })
  })

  it('counts again on Yes, save, and asks again if the number changed', async () => {
    const user = userEvent.setup()
    const storage = existingStorage()
    renderHydroponics(storage)
    await user.click(screen.getByRole('button', { name: 'Edit Low nutrient unit' }))
    await fillUnitForm(user, unitsSection(), { levels: '4', slots: '5' })
    await user.keyboard('{Enter}')
    expect(screen.getByText(/^2 planted slots are outside/)).toHaveFocus()

    // While the question is open, another slot outside the new size gets a plant.
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Low nutrient unit Level 6 Slot 1' }),
      'Lettuce',
    )
    await user.click(screen.getByRole('button', { name: 'Yes, save Low nutrient unit' }))
    expect(
      screen.getByText('3 planted slots are outside the new size and will be emptied. Save anyway?'),
    ).toHaveFocus()
    expect(loadState(storage).hydroponics.units[0].levels).toBe(6)

    await user.click(screen.getByRole('button', { name: 'Yes, save Low nutrient unit' }))
    expect(toggle('Low nutrient unit')).toHaveFocus()
    expect(loadState(storage).hydroponics.units[0]).toMatchObject({ levels: 4, slotsPerLevel: 5 })
  })

  it('Cancel closes the form unchanged and returns focus to Edit', async () => {
    const user = userEvent.setup()
    renderHydroponics(existingStorage())
    const edit = screen.getByRole('button', { name: 'Edit High nutrient unit' })
    await user.click(edit)
    await fillUnitForm(user, unitsSection(), { name: 'Changed' })
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(edit).toHaveFocus()
    expect(toggle('High nutrient unit')).toBeInTheDocument()
  })
})

describe('Removing a unit', () => {
  it('confirms, naming the planted slots, then focuses the next unit, or the heading when none are left', async () => {
    const user = userEvent.setup()
    const tower = makeUnit('u1', 'Tower', 2, 2)
    tower.slots[0] = { kind: 'catalog', id: 'basil' }
    const storage = storageWithUnits([tower, makeUnit('u2', 'Shelf', 1, 3)])
    renderHydroponics(storage)

    const remove = screen.getByRole('button', { name: 'Remove Tower' })
    await user.click(remove)
    expect(screen.getByText('Remove Tower? Its 1 planted slot will be lost.')).toHaveFocus()
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(remove).toHaveFocus()

    await user.click(remove)
    await user.click(screen.getByRole('button', { name: 'Yes, remove Tower' }))
    expect(toggle('Shelf')).toHaveFocus()
    expect(within(unitsSection()).queryByRole('button', { name: 'Tower' })).not.toBeInTheDocument()
    await waitFor(() => expect(message()).toHaveTextContent('Removed Tower.'))
    expect(loadState(storage).hydroponics.units.map((u) => u.name)).toEqual(['Shelf'])

    await user.click(screen.getByRole('button', { name: 'Remove Shelf' }))
    expect(screen.getByText('Remove Shelf?')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Yes, remove Shelf' }))
    expect(screen.getByRole('heading', { level: 3, name: 'My units' })).toHaveFocus()
    expect(screen.getByText('Set up your hydroponic units to plan what grows in each slot.')).toBeInTheDocument()
    expect(loadState(storage).hydroponics.units).toEqual([])
  })

  it('focuses the previous unit after removing the last one in the list', async () => {
    const user = userEvent.setup()
    renderHydroponics(storageWithUnits([makeUnit('u1', 'Tower', 1, 1), makeUnit('u2', 'Shelf', 1, 1)]))
    await user.click(screen.getByRole('button', { name: 'Remove Shelf' }))
    await user.click(screen.getByRole('button', { name: 'Yes, remove Shelf' }))
    expect(toggle('Tower')).toHaveFocus()
  })
})
