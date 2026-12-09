// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { defaultState, saveState, STORAGE_KEY, type AppState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
  setDate,
} from './test-utils'

// Lettuce's fall crop is sown 8 to 6 weeks before the first frost: Aug 12 – Aug 26.
const LAST_FROST = '2027-05-05'
const FIRST_FROST = '2027-10-07'
const LETTUCE_FALL_SOW = 'Lettuce: Sow fall crop outdoors'
const MISSING_FIRST_FROST = 'Lettuce: fall crop skipped because no first fall frost date is set.'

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
  saveState({ ...defaultState(), ...extra }, storage)
  return storage
}

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

function fallCropBoxes(): HTMLElement[] {
  return screen.queryAllByRole('checkbox', { name: /^Also plant a fall crop/ })
}

function fallCropHint(): HTMLElement | null {
  return screen.queryByText(/count back from your first fall frost/)
}

function schedule(): HTMLElement {
  return screen.getByRole('region', { name: 'Planting schedule' })
}

function taskRow(name: string): HTMLElement | undefined {
  return within(schedule())
    .queryAllByRole('row')
    .find((tr) => tr.textContent?.includes(name))
}

describe('fall crop opt-in on Setup', () => {
  it('appears only for selected plants that can grow a fall crop', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    expect(fallCropBoxes()).toHaveLength(0)
    expect(fallCropHint()).toBeNull()

    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    expect(fallCropBoxes()).toHaveLength(0)
    expect(fallCropHint()).toBeNull()

    await user.click(screen.getByRole('checkbox', { name: 'Lettuce' }))
    expect(fallCropBoxes()).toHaveLength(1)
    expect(fallCropHint()).toBeInTheDocument()
    const box = screen.getByRole('checkbox', { name: 'Also plant a fall crop for Lettuce' })
    expect(box).not.toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Lettuce' }))
    expect(fallCropBoxes()).toHaveLength(0)
    expect(fallCropHint()).toBeNull()
  })

  it('names each checkbox for its plant and describes it with the hint', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    const ids = fallCropBoxes().map((b) => b.id)
    expect(ids).toEqual([
      'fall-crop-bok-choy',
      'fall-crop-broccoli',
      'fall-crop-bush-bean',
      'fall-crop-carrot',
      'fall-crop-lettuce',
      'fall-crop-pea',
      'fall-crop-spinach',
    ])
    const broccoli = screen.getByRole('checkbox', { name: 'Also plant a fall crop for Broccoli' })
    // The visible label text, with the plant name only for screen readers.
    const label = document.querySelector(`label[for="${broccoli.id}"]`)
    expect(label).toHaveTextContent('Also plant a fall crop for Broccoli')
    expect(label?.querySelector('.visually-hidden')).toHaveTextContent('for Broccoli')
    expect(broccoli).toHaveAccessibleDescription(/count back from your first fall frost/)
  })

  it('comes right after its plant in the tab order', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    const lettuce = screen.getByRole('checkbox', { name: 'Lettuce' })
    await user.click(lettuce)
    expect(lettuce).toHaveFocus()
    await user.tab()
    const fallCrop = screen.getByRole('checkbox', { name: 'Also plant a fall crop for Lettuce' })
    expect(fallCrop).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('checkbox', { name: 'Luffa gourd' })).toHaveFocus()
  })

  it('saves the opt-in and restores it after a reload', async () => {
    const user = userEvent.setup()
    const storage = new MemoryStorage()
    const first = render(<App storage={storage} />)
    await user.click(screen.getByRole('checkbox', { name: 'Pea' }))
    await user.click(screen.getByRole('checkbox', { name: 'Also plant a fall crop for Pea' }))
    expect(stored(storage).fallCropPlantIds).toEqual(['pea'])
    first.unmount()

    render(<App storage={storage} />)
    expect(screen.getByRole('checkbox', { name: 'Also plant a fall crop for Pea' })).toBeChecked()
  })

  it('has no axe violations with fall crop checkboxes shown', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    await user.click(screen.getByRole('checkbox', { name: 'Also plant a fall crop for Broccoli' }))
    expect(await axeViolations()).toEqual([])
  })
})

describe('fall crops in the plan', () => {
  it('adds and removes the fall tasks when the opt-in is toggled', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, LAST_FROST)
    setDate(/first fall frost/i, FIRST_FROST)
    await user.click(screen.getByRole('checkbox', { name: 'Lettuce' }))

    await goToPage(user, 'My plan')
    expect(taskRow(LETTUCE_FALL_SOW)).toBeUndefined()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Also plant a fall crop for Lettuce' }))
    await goToPage(user, 'My plan')
    expect(taskRow(LETTUCE_FALL_SOW)).toHaveTextContent('Aug 12 – Aug 26')
    expect(screen.getByRole('table', { name: 'August 2027' })).toBeInTheDocument()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Also plant a fall crop for Lettuce' }))
    await goToPage(user, 'My plan')
    expect(taskRow(LETTUCE_FALL_SOW)).toBeUndefined()
  })

  it('schedules broccoli’s indoor start, hardening off and transplant for the fall crop', () => {
    render(
      <App
        storage={storageWith({
          settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
          selectedPlantIds: ['broccoli'],
          fallCropPlantIds: ['broccoli'],
        })}
      />,
    )
    const rows: [string, string][] = [
      ['Broccoli: Start seeds indoors for fall crop', 'Jun 17 – Jul 1'],
      ['Broccoli: Begin hardening off fall crop', 'Jul 8 – Jul 14'],
      ['Broccoli: Transplant fall crop outdoors', 'Jul 15 – Jul 29'],
    ]
    for (const [task, dates] of rows) expect(taskRow(task)).toHaveTextContent(dates)
  })

  it('says fall crop dates need a first fall frost when none is entered', async () => {
    const user = userEvent.setup()
    render(
      <App
        storage={storageWith({
          settings: { lastFrost: LAST_FROST },
          selectedPlantIds: ['lettuce'],
          fallCropPlantIds: ['lettuce'],
        })}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(MISSING_FIRST_FROST)
    expect(taskRow(LETTUCE_FALL_SOW)).toBeUndefined()
    expect(await axeViolations()).toEqual([])

    await goToPage(user, 'Setup')
    setDate(/first fall frost/i, FIRST_FROST)
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).not.toHaveTextContent(MISSING_FIRST_FROST)
    expect(taskRow(LETTUCE_FALL_SOW)).toBeDefined()
  })

  it('does not schedule a stored opt-in for a plant that is not selected', () => {
    render(
      <App
        storage={storageWith({
          settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
          selectedPlantIds: ['tomato'],
          fallCropPlantIds: ['lettuce'],
        })}
      />,
    )
    expect(taskRow('Lettuce')).toBeUndefined()
  })

  it('marks a fall task done under its own key, apart from the spring sowing', async () => {
    const user = userEvent.setup()
    const storage = storageWith({
      settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
      selectedPlantIds: ['lettuce'],
      fallCropPlantIds: ['lettuce'],
      showCompleted: true,
    })
    render(<App storage={storage} />)
    await user.click(screen.getByRole('checkbox', { name: `Done ${LETTUCE_FALL_SOW}` }))
    expect(stored(storage).done).toEqual(['lettuce-fallDirectSow-2027'])
    const completed = screen.getByRole('table', { name: 'Completed' })
    expect(
      within(completed).getByRole('rowheader', { name: `${LETTUCE_FALL_SOW}` }),
    ).toBeInTheDocument()
    const springSow = screen.getByRole('checkbox', { name: 'Done Lettuce: Direct sow outdoors' })
    expect(springSow).not.toBeChecked()
  })

  it('lists a fall task in the week view; done, it moves to Completed without Tips', async () => {
    // Bok choy has tips and, like lettuce, a fall sowing 8 to 6 weeks before the first frost.
    const BOK_CHOY_FALL_SOW = 'Bok choy: Sow fall crop outdoors'
    const user = userEvent.setup()
    const storage = storageWith({
      settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
      selectedPlantIds: ['bok-choy'],
      fallCropPlantIds: ['bok-choy'],
      view: 'week',
      showCompleted: true,
    })
    // Thursday Aug 12, 2027: the week the fall sowing opens.
    render(<App today="2027-08-12" storage={storage} />)
    expect(screen.getByRole('heading', { level: 4, name: /^This week: Aug 8/ })).toBeInTheDocument()
    const starting = screen.getByRole('table', { name: 'Starting this week' })
    const row = within(starting).getByRole('rowheader', { name: BOK_CHOY_FALL_SOW })
    expect(within(row).getByRole('button', { name: 'Tips for Bok choy' })).toBeInTheDocument()

    await user.click(within(starting).getByRole('checkbox', { name: `Done ${BOK_CHOY_FALL_SOW}` }))
    expect(stored(storage).done).toEqual(['bok-choy-fallDirectSow-2027'])
    const completed = screen.getByRole('table', { name: 'Completed' })
    expect(
      within(completed).getByRole('rowheader', { name: `${BOK_CHOY_FALL_SOW}` }),
    ).toBeInTheDocument()
    expect(within(completed).queryAllByRole('button', { name: /^Tips\b/ })).toHaveLength(0)
  })

  it('shows fall crop chips in the month view in the spring step’s colour, named in text', () => {
    render(
      <App
        today="2027-08-02"
        storage={storageWith({
          settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
          selectedPlantIds: ['lettuce'],
          fallCropPlantIds: ['lettuce'],
          view: 'month',
        })}
      />,
    )
    const day = screen.getByRole('button', { name: (n) => n.startsWith('Thu, Aug 12, 2027') })
    const chip = day.querySelector('.chip')
    expect(chip).toHaveClass('chip-directSow')
    expect(chip).toHaveTextContent('Lettuce Fall sow')
  })

  it('has no axe violations with fall tasks in the plan', async () => {
    render(
      <App
        storage={storageWith({
          settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
          selectedPlantIds: ['broccoli', 'lettuce'],
          fallCropPlantIds: ['broccoli', 'lettuce'],
        })}
      />,
    )
    expect(taskRow(LETTUCE_FALL_SOW)).toBeDefined()
    expect(await axeViolations()).toEqual([])
  })
})
