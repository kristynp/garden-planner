// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { sanitizeHydroponics, type HydroponicsState } from './lib/hydroponics'
import { emptySlots, slotIndex as unitSlotIndex } from './lib/hydroUnits'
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

function storageWith(hydroponics: HydroponicsState): MemoryStorage {
  const storage = new MemoryStorage()
  saveState({ ...defaultState(), hydroponics }, storage)
  return storage
}

const SIX = { levels: 6, slotsPerLevel: 6 }
const slotIndex = (level: number, slot: number) => unitSlotIndex(SIX, level, slot)
const emptyUnit = () => emptySlots(SIX)

/**
 * The two 6×6 units every user had before units could be set up, as loaded from an older
 * save: "Low nutrient unit" (low) and "High nutrient unit" (high), with these slots.
 */
function twoUnits(low: unknown[] = [], high: unknown[] = []): HydroponicsState['units'] {
  return sanitizeHydroponics({ units: { low, high } }).units
}

/** Storage for an existing user with the two older units, empty. */
function twoUnitStorage(): MemoryStorage {
  return storageWith({ units: twoUnits(), plants: [], notes: '' })
}

function renderHydroponics(storage: StorageLike = twoUnitStorage()) {
  window.history.replaceState(null, '', '#hydroponics')
  return render(<App storage={storage} today={TODAY} />)
}

function slotSelect(unit: 'Low' | 'High', level: number, slot: number): HTMLSelectElement {
  return screen.getByRole('combobox', { name: `${unit} nutrient unit Level ${level} Slot ${slot}` })
}

function unitBlock(name: string): HTMLElement {
  const block = screen.getByRole('heading', { level: 4, name }).closest('.hydro-unit')
  if (!(block instanceof HTMLElement)) throw new Error(`No unit ${name}`)
  return block
}

/** The plant names in the notes section's list, in page order. */
function plantNames(): string[] {
  return Array.from(document.querySelectorAll('.hydro-plant-name'), (el) => el.textContent ?? '')
}

function nameField(): HTMLElement {
  return screen.getByRole('combobox', { name: 'Plant name' })
}

async function addPlant(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.clear(nameField())
  await user.type(nameField(), name)
  await user.click(screen.getByRole('button', { name: 'Add' }))
}

describe('My units', () => {
  it('shows each unit as six levels, top first, of six labelled slots, all empty', () => {
    renderHydroponics()
    for (const name of ['Low nutrient unit', 'High nutrient unit']) {
      const block = within(unitBlock(name))
      const levels = block.getAllByRole('group')
      expect(levels.map((g) => g.querySelector('legend')?.textContent)).toEqual([
        'Level 6',
        'Level 5',
        'Level 4',
        'Level 3',
        'Level 2',
        'Level 1',
      ])
      for (const level of levels) {
        expect(within(level).getAllByRole('combobox')).toHaveLength(6)
        expect(within(level).getAllByText(/^Slot \d$/).map((l) => l.textContent)).toEqual([
          'Slot 1',
          'Slot 2',
          'Slot 3',
          'Slot 4',
          'Slot 5',
          'Slot 6',
        ])
      }
      expect(block.getByText('0 of 36 slots planted')).toBeInTheDocument()
    }
    expect(slotSelect('High', 6, 1)).toHaveValue('')
    expect(within(slotSelect('High', 6, 1)).getByRole('option', { selected: true })).toHaveTextContent(
      'Empty',
    )
  })

  it('offers Empty, then the catalog plants alphabetically, with no My plants group yet', () => {
    renderHydroponics()
    const options = within(slotSelect('Low', 1, 1)).getAllByRole('option').map((o) => o.textContent)
    expect(options[0]).toBe('Empty')
    expect(options.slice(1, 4)).toEqual(['Arugula', 'Basil', 'Bok choy'])
    expect(options.slice(1)).toEqual([...options.slice(1)].sort())
    expect(options).toContain('Tomato')
    expect(slotSelect('Low', 1, 1).querySelector('optgroup')).toBeNull()
  })

  it('places a plant, updates the count and saves it', async () => {
    const user = userEvent.setup()
    const storage = twoUnitStorage()
    renderHydroponics(storage)
    await user.selectOptions(slotSelect('Low', 6, 2), 'Lettuce')
    await user.selectOptions(slotSelect('Low', 1, 6), 'Basil')
    expect(slotSelect('Low', 6, 2)).toHaveDisplayValue('Lettuce')
    expect(within(unitBlock('Low nutrient unit')).getByText('2 of 36 slots planted')).toBeInTheDocument()
    expect(within(unitBlock('High nutrient unit')).getByText('0 of 36 slots planted')).toBeInTheDocument()
    const saved = loadState(storage).hydroponics
    expect(saved.units[0].slots[slotIndex(6, 2)]).toEqual({ kind: 'catalog', id: 'lettuce' })
    expect(saved.units[0].slots[slotIndex(1, 6)]).toEqual({ kind: 'catalog', id: 'basil' })

    await user.selectOptions(slotSelect('Low', 6, 2), 'Empty')
    expect(loadState(storage).hydroponics.units[0].slots[slotIndex(6, 2)]).toBeNull()
    expect(within(unitBlock('Low nutrient unit')).getByText('1 of 36 slots planted')).toBeInTheDocument()
  })

  it('notes a plant in the other unit, one line per plant, announcing only its first slot', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    const low = unitBlock('Low nutrient unit')
    const message = screen.getByTestId('hydro-units-message')
    expect(message).toHaveAttribute('aria-live', 'polite')
    expect(low.querySelector('.hydro-unit-notes')).toBeNull()

    await user.selectOptions(slotSelect('Low', 2, 3), 'Tomato')
    await waitFor(() =>
      expect(message).toHaveTextContent('Tomato is usually grown in a high nutrient unit.'),
    )
    expect(within(low).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Tomato (level 2, slot 3) is usually grown in a high nutrient unit.',
    ])

    // A second tomato only updates the visible note; nothing new is announced.
    await user.selectOptions(slotSelect('Low', 4, 1), 'Tomato')
    await user.selectOptions(slotSelect('Low', 1, 1), 'Lettuce')
    expect(within(low).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Tomato (level 4, slot 1; level 2, slot 3) is usually grown in a high nutrient unit.',
    ])
    expect(message).toHaveTextContent('Tomato is usually grown in a high nutrient unit.')
    // The visible notes are not a live region, so they aren't re-read as they grow.
    expect(within(low).getByRole('list').closest('[aria-live]')).toBeNull()

    await user.selectOptions(slotSelect('Low', 6, 6), 'Pepper')
    await waitFor(() =>
      expect(message).toHaveTextContent('Pepper is usually grown in a high nutrient unit.'),
    )
  })

  it('loads saved slots', () => {
    const low = emptyUnit()
    low[slotIndex(3, 4)] = { kind: 'catalog', id: 'kale' }
    renderHydroponics(storageWith({ units: twoUnits(low), plants: [], notes: '' }))
    expect(slotSelect('Low', 3, 4)).toHaveDisplayValue('Kale')
    expect(within(unitBlock('Low nutrient unit')).getByText('1 of 36 slots planted')).toBeInTheDocument()
  })
})

describe('Unit layout', () => {
  function toggle(unit: 'Low' | 'High'): HTMLElement {
    return screen.getByRole('button', { name: `${unit} nutrient unit` })
  }

  it('names every slot menu by unit, level and slot', () => {
    renderHydroponics()
    expect(screen.getAllByRole('combobox', { name: /nutrient unit Level \d Slot \d$/ })).toHaveLength(72)
    for (const unit of ['Low', 'High'] as const) {
      for (const [level, slot] of [[6, 1], [6, 6], [1, 1], [3, 4]]) {
        expect(slotSelect(unit, level, slot)).toHaveAccessibleName(
          `${unit} nutrient unit Level ${level} Slot ${slot}`,
        )
      }
    }
  })

  it('has one aria-hidden row of column labels per unit, above the levels', () => {
    renderHydroponics()
    const block = unitBlock('Low nutrient unit')
    const columns = block.querySelector('.hydro-columns')
    expect(columns).toHaveAttribute('aria-hidden', 'true')
    expect(Array.from(columns!.children, (c) => c.textContent)).toEqual([
      'Slot 1',
      'Slot 2',
      'Slot 3',
      'Slot 4',
      'Slot 5',
      'Slot 6',
    ])
    expect(document.querySelectorAll('.hydro-columns')).toHaveLength(2)
    const firstLevel = within(block).getAllByRole('group')[0]
    expect(columns!.compareDocumentPosition(firstLevel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('puts the unit name in a disclosure button inside the h4, open by default', () => {
    renderHydroponics()
    const heading = screen.getByRole('heading', { level: 4, name: 'Low nutrient unit' })
    const button = within(heading).getByRole('button', { name: 'Low nutrient unit' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const body = document.getElementById(button.getAttribute('aria-controls') ?? '')
    expect(body).not.toBeNull()
    expect(body).toBeVisible()
    expect(within(body!).getAllByRole('group')).toHaveLength(6)
  })

  it('collapses and expands by keyboard, keeping the count and Clear unit', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    // Tomato's guide unit is the high one, so the low unit gets a note.
    await user.selectOptions(slotSelect('Low', 6, 1), 'Tomato')
    await user.selectOptions(slotSelect('High', 6, 1), 'Tomato')
    const low = unitBlock('Low nutrient unit')
    expect(within(low).getByRole('listitem')).toBeInTheDocument() // the mismatch note

    toggle('Low').focus()
    await user.keyboard('{Enter}')
    expect(toggle('Low')).toHaveAttribute('aria-expanded', 'false')
    expect(toggle('Low')).toHaveFocus()
    // Hidden: out of the accessibility tree and the tab order.
    expect(within(low).queryAllByRole('combobox')).toHaveLength(0)
    expect(within(low).queryAllByRole('group')).toHaveLength(0)
    expect(within(low).queryByRole('listitem')).not.toBeInTheDocument()
    expect(within(low).getByText('1 of 36 slots planted')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear unit: Low nutrient unit' })).toBeVisible()
    // The header's buttons come next: Edit, then Clear unit.
    await user.tab()
    expect(screen.getByRole('button', { name: 'Edit Low nutrient unit' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Clear unit: Low nutrient unit' })).toHaveFocus()
    // The other unit is unaffected.
    expect(toggle('High')).toHaveAttribute('aria-expanded', 'true')
    expect(slotSelect('High', 6, 1)).toBeVisible()

    toggle('Low').focus()
    await user.keyboard(' ')
    expect(toggle('Low')).toHaveAttribute('aria-expanded', 'true')
    expect(slotSelect('Low', 6, 1)).toHaveDisplayValue('Tomato')
  })

  it('clears a collapsed unit, focusing its disclosure button', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await user.selectOptions(slotSelect('Low', 2, 3), 'Kale')
    await user.click(toggle('Low'))
    await user.click(screen.getByRole('button', { name: 'Clear unit: Low nutrient unit' }))
    await user.click(screen.getByRole('button', { name: 'Yes, clear Low nutrient unit' }))
    expect(toggle('Low')).toHaveFocus()
    expect(toggle('Low')).toHaveAttribute('aria-expanded', 'false')
    expect(within(unitBlock('Low nutrient unit')).getByText('0 of 36 slots planted')).toBeInTheDocument()
    await user.click(toggle('Low'))
    expect(slotSelect('Low', 2, 3)).toHaveValue('')
  })

  it('has no axe violations expanded or collapsed', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await user.selectOptions(slotSelect('Low', 6, 1), 'Tomato')
    expect(await axeViolations()).toEqual([])
    await user.click(toggle('Low'))
    await user.click(toggle('High'))
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Clear unit: Low nutrient unit' }))
    expect(await axeViolations()).toEqual([])
  })
})

describe('Clear unit', () => {
  function clearButton(unit: 'Low' | 'High') {
    return screen.queryByRole('button', { name: `Clear unit: ${unit} nutrient unit` })
  }

  it('is not offered while a unit is empty', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    expect(clearButton('Low')).not.toBeInTheDocument()
    expect(clearButton('High')).not.toBeInTheDocument()
    await user.selectOptions(slotSelect('High', 2, 2), 'Tomato')
    expect(clearButton('High')).toBeInTheDocument()
    expect(clearButton('Low')).not.toBeInTheDocument()
  })

  it('asks first; Cancel keeps the slots and returns focus to the button', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await user.selectOptions(slotSelect('Low', 6, 1), 'Basil')
    await user.selectOptions(slotSelect('Low', 1, 6), 'Mint')
    await user.click(clearButton('Low')!)
    const question = screen.getByText('Clear all 2 planted slots in Low nutrient unit?')
    expect(question).toHaveFocus()
    expect(within(unitBlock('Low nutrient unit')).getByText('2 of 36 slots planted')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText(/^Clear all/)).not.toBeInTheDocument()
    expect(clearButton('Low')).toHaveFocus()
    expect(slotSelect('Low', 6, 1)).toHaveDisplayValue('Basil')
  })

  it('says "the 1 planted slot" for one slot', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await user.selectOptions(slotSelect('High', 3, 3), 'Pepper')
    await user.click(clearButton('High')!)
    expect(screen.getByText('Clear the 1 planted slot in High nutrient unit?')).toHaveFocus()
  })

  it('empties only that unit, focuses its disclosure button and announces it', async () => {
    const user = userEvent.setup()
    const storage = twoUnitStorage()
    renderHydroponics(storage)
    await addPlant(user, 'Lemon balm')
    await user.type(screen.getByRole('textbox', { name: 'General notes' }), 'Keep me')
    await user.selectOptions(slotSelect('Low', 6, 1), 'Basil')
    await user.selectOptions(slotSelect('Low', 5, 2), 'Lemon balm')
    await user.selectOptions(slotSelect('High', 1, 1), 'Tomato')

    await user.click(clearButton('Low')!)
    await user.click(screen.getByRole('button', { name: 'Yes, clear Low nutrient unit' }))

    const low = unitBlock('Low nutrient unit')
    expect(within(low).getByText('0 of 36 slots planted')).toBeInTheDocument()
    expect(slotSelect('Low', 6, 1)).toHaveValue('')
    expect(slotSelect('Low', 5, 2)).toHaveValue('')
    expect(slotSelect('High', 1, 1)).toHaveDisplayValue('Tomato')
    expect(clearButton('Low')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Low nutrient unit' })).toHaveFocus()
    await waitFor(() =>
      expect(screen.getByTestId('hydro-units-message')).toHaveTextContent(
        'Cleared Low nutrient unit.',
      ),
    )

    const saved = loadState(storage).hydroponics
    expect(saved.units[0].slots.every((slot) => slot === null)).toBe(true)
    expect(saved.units[1].slots[slotIndex(1, 1)]).toEqual({ kind: 'catalog', id: 'tomato' })
    expect(saved.plants.map((e) => e.name)).toEqual(['Lemon balm'])
    expect(saved.notes).toBe('Keep me')
  })

  it('has no axe violations with the confirmation open', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await user.selectOptions(slotSelect('Low', 4, 4), 'Kale')
    expect(await axeViolations()).toEqual([])
    await user.click(clearButton('Low')!)
    expect(await axeViolations()).toEqual([])
  })
})

describe('Hydroponics notes', () => {
  it('has general notes first, then a Plants subheading over the list', () => {
    renderHydroponics()
    const section = screen.getByRole('region', { name: 'Hydroponics notes' })
    const general = within(section).getByRole('textbox', { name: 'General notes' })
    const plants = within(section).getByRole('heading', { level: 4, name: 'Plants' })
    // General notes come before the Plants subheading, which comes before the name field.
    expect(general.compareDocumentPosition(plants) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(plants.compareDocumentPosition(nameField()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Plant names aren't headings, so the only h4 in the section is Plants.
    expect(within(section).getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual(['Plants'])
  })

  it('saves general notes as typed', async () => {
    const user = userEvent.setup()
    const storage = twoUnitStorage()
    renderHydroponics(storage)
    const general = screen.getByRole('textbox', { name: 'General notes' })
    expect(general).toHaveValue('')
    await user.type(general, 'Pump replaced {enter}in May')
    expect(general).toHaveValue('Pump replaced \nin May')
    expect(loadState(storage).hydroponics.notes).toBe('Pump replaced \nin May')
  })

  it('starts with a short empty message and catalog suggestions', () => {
    renderHydroponics()
    const section = screen.getByRole('region', { name: 'Hydroponics notes' })
    expect(within(section).getByText('No plants yet. Add ones that have grown well, with notes on each.')).toBeInTheDocument()
    const list = document.getElementById(nameField().getAttribute('list') ?? '')
    expect(list?.tagName).toBe('DATALIST')
    expect(Array.from(list!.querySelectorAll('option'), (o) => o.value)).toContain('Lettuce')
  })

  it('adds a catalog plant with its guide line, and a custom plant without one', async () => {
    const user = userEvent.setup()
    const storage = twoUnitStorage()
    renderHydroponics(storage)
    await addPlant(user, 'lettuce')
    expect(nameField()).toHaveValue('')
    expect(screen.getByText('Added Lettuce.')).toBeInTheDocument()
    await addPlant(user, 'Lemon balm')

    const items = within(screen.getByRole('region', { name: 'Hydroponics notes' }))
      .getAllByRole('listitem')
    expect(plantNames()).toEqual(['Lemon balm', 'Lettuce'])
    expect(items).toHaveLength(2)
    expect(items[1]).toHaveTextContent('Low nutrient · EC 0.8–1.2 · pH 5.5–6.5')
    expect(items[0].querySelector('.hydro-plant-guide')).toBeNull()
    expect(loadState(storage).hydroponics.plants.map((e) => e.name)).toEqual(['Lettuce', 'Lemon balm'])
  })

  it('refuses a duplicate name with an error tied to the field, cleared on typing', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await addPlant(user, 'Basil')
    await addPlant(user, '  BASIL ')
    const field = nameField()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(/Basil is already in your list\./)
    expect(plantNames()).toEqual(['Basil'])

    await user.type(field, 'x')
    expect(field).not.toHaveAttribute('aria-invalid')
    expect(field).not.toHaveAccessibleDescription(/already/)
  })

  it('refuses an empty name', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(nameField()).toHaveAccessibleDescription(/Enter a plant name\./)
  })

  it('saves notes as typed', async () => {
    const user = userEvent.setup()
    const storage = twoUnitStorage()
    renderHydroponics(storage)
    await addPlant(user, 'Basil')
    const toggle = screen.getByRole('button', { name: 'Add notes for Basil' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox', { name: 'Notes for Basil' })).not.toBeInTheDocument()
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const notes = screen.getByRole('textbox', { name: 'Notes for Basil' })
    // The panel opens below the whole row (name, toggle, Remove), so the row doesn't move.
    const row = toggle.closest('.hydro-plant-row')
    expect(row).toContainElement(screen.getByRole('button', { name: 'Remove Basil' }))
    expect(row).not.toContainElement(notes)
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).toContainElement(notes)
    await user.type(notes, 'Grew fast {enter}under the light')
    expect(notes).toHaveValue('Grew fast \nunder the light')
    expect(loadState(storage).hydroponics.plants[0].notes).toBe('Grew fast \nunder the light')
    // With notes, the toggle says "Notes"; closing it hides the field again.
    expect(toggle).toHaveAccessibleName('Show notes for Basil')
    expect(toggle).toHaveTextContent('Notes')
    await user.click(toggle)
    expect(screen.queryByRole('textbox', { name: 'Notes for Basil' })).not.toBeInTheDocument()
  })

  it('offers the user’s own plants in the slot menus', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await addPlant(user, 'Lemon balm')
    await addPlant(user, 'Basil')
    const group = slotSelect('High', 6, 1).querySelector('optgroup')
    expect(group).toHaveAttribute('label', 'My plants')
    // Catalog plants stay in the main list, not under My plants.
    expect(Array.from(group!.querySelectorAll('option'), (o) => o.textContent)).toEqual(['Lemon balm'])
    await user.selectOptions(slotSelect('High', 6, 1), 'Lemon balm')
    expect(slotSelect('High', 6, 1)).toHaveDisplayValue('Lemon balm')
  })

  it('confirms before removing; Cancel keeps the plant and returns focus to Remove', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await addPlant(user, 'Basil')
    await user.click(screen.getByRole('button', { name: 'Remove Basil' }))
    const message = screen.getByText('Remove Basil and its notes?')
    expect(message).toHaveFocus()
    // Remove isn't a disclosure; focus moving to the message is what tells the user.
    expect(screen.getByRole('button', { name: 'Remove Basil' })).not.toHaveAttribute('aria-expanded')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(plantNames()).toEqual(['Basil'])
    expect(screen.getByRole('button', { name: 'Remove Basil' })).toHaveFocus()
  })

  it('removes a plant and empties its slots, focusing the name field', async () => {
    const user = userEvent.setup()
    const storage = twoUnitStorage()
    renderHydroponics(storage)
    await addPlant(user, 'Lemon balm')
    await user.selectOptions(slotSelect('Low', 5, 5), 'Lemon balm')
    await user.selectOptions(slotSelect('High', 1, 1), 'Lemon balm')

    await user.click(screen.getByRole('button', { name: 'Remove Lemon balm' }))
    expect(
      screen.getByText('Remove Lemon balm and its notes? It will also be taken out of 2 slots in your units.'),
    ).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Yes, remove Lemon balm' }))

    expect(plantNames()).toEqual([])
    expect(screen.getByText('Removed Lemon balm.')).toBeInTheDocument()
    expect(nameField()).toHaveFocus()
    expect(slotSelect('Low', 5, 5)).toHaveValue('')
    expect(slotSelect('High', 1, 1)).toHaveValue('')
    expect(slotSelect('Low', 5, 5).querySelector('optgroup')).toBeNull()
    const saved = loadState(storage).hydroponics
    expect(saved.plants).toEqual([])
    expect(saved.units[0].slots.every((s) => s === null)).toBe(true)
  })

  it('loads saved plants and notes', async () => {
    const user = userEvent.setup()
    renderHydroponics(
      storageWith({
        units: twoUnits(),
        plants: [{ id: 'p1', name: 'Shiso', notes: 'Bolted early' }],
        notes: 'Pump replaced in May.',
      }),
    )
    expect(screen.getByRole('textbox', { name: 'General notes' })).toHaveValue('Pump replaced in May.')
    const toggle = screen.getByRole('button', { name: 'Show notes for Shiso' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(screen.getByRole('textbox', { name: 'Notes for Shiso' })).toHaveValue('Bolted early')
  })
})

describe('Save failure', () => {
  it('says changes couldn’t be saved when storage fails', async () => {
    const user = userEvent.setup()
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
    }
    renderHydroponics(storage)
    await addPlant(user, 'Basil')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Couldn’t save your changes in this browser.',
    )
  })
})

describe('Hydroponics page accessibility with data', () => {
  it('has no axe violations with plants placed, notes shown, an error and a confirmation', async () => {
    const user = userEvent.setup()
    renderHydroponics()
    await addPlant(user, 'Lemon balm')
    await addPlant(user, 'Lettuce')
    await user.selectOptions(slotSelect('High', 3, 3), 'Basil')
    await user.selectOptions(slotSelect('Low', 6, 1), 'Lemon balm')
    // Notes toggles closed.
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Add notes for Lettuce' }))
    await user.type(screen.getByRole('textbox', { name: 'Notes for Lettuce' }), 'Crisp.')
    await user.click(screen.getByRole('button', { name: 'Add notes for Lemon balm' }))
    expect(await axeViolations()).toEqual([])

    await addPlant(user, 'lettuce')
    await user.click(screen.getByRole('button', { name: 'Remove Lemon balm' }))
    expect(await axeViolations()).toEqual([])
  })
})
