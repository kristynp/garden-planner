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
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
  setDate,
  storageWithoutFertilizing,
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
  const storage = storageWithoutFertilizing()
  saveState({ ...defaultState(), fertilize: FERTILIZE_OFF, ...extra }, storage)
  return storage
}

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

function schedule(): HTMLElement {
  return screen.getByRole('region', { name: 'Plant schedule' })
}

function taskRow(name: string): HTMLElement | undefined {
  return within(schedule())
    .queryAllByRole('row')
    .find((tr) => tr.textContent?.includes(name))
}

describe('fall crop checkboxes on Setup', () => {
  it('are always shown, one per plant with a fall planting, independent of Spring', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} />)
    const names = screen
      .getAllByRole('checkbox', { name: /^Fall / })
      .map((b) => b.getAttribute('aria-labelledby'))
    expect(names).toEqual(
      [
        'bok-choy',
        'broccoli',
        'bush-bean',
        'carrot',
        'foxtail-lily',
        'garlic',
        'hyacinth',
        'kohlrabi',
        'lettuce',
        'pea',
        'spinach',
        'tulip',
      ].map((id) => `plants-fall-col plant-name-${id}`),
    )
    const fallLettuce = screen.getByRole('checkbox', { name: 'Fall Lettuce' })
    await user.click(fallLettuce)
    expect(fallLettuce).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Spring Lettuce' })).not.toBeChecked()
  })

  it('comes right after its plant’s Spring checkbox in the tab order', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} />)
    const spring = screen.getByRole('checkbox', { name: 'Spring Lettuce' })
    await user.click(spring)
    expect(spring).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('checkbox', { name: 'Fall Lettuce' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('checkbox', { name: 'Spring Luffa gourd' })).toHaveFocus()
  })

  it('saves the opt-in and restores it after a reload', async () => {
    const user = userEvent.setup()
    const storage = storageWithoutFertilizing()
    const first = render(<App storage={storage} />)
    await user.click(screen.getByRole('checkbox', { name: 'Fall Pea' }))
    expect(stored(storage).fallCropPlantIds).toEqual(['pea'])
    expect(stored(storage).selectedPlantIds).toEqual([])
    first.unmount()

    render(<App storage={storage} />)
    expect(screen.getByRole('checkbox', { name: 'Fall Pea' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Spring Pea' })).not.toBeChecked()
  })

  it('has no axe violations with fall crops ticked', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} />)
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    await user.click(screen.getByRole('checkbox', { name: 'Fall Broccoli' }))
    expect(await axeViolations()).toEqual([])
  })
})

describe('fall crops in the plan', () => {
  it('adds and removes the fall tasks when the opt-in is toggled', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} />)
    setDate(/last spring frost/i, LAST_FROST)
    setDate(/first fall frost/i, FIRST_FROST)
    await user.click(screen.getByRole('checkbox', { name: 'Spring Lettuce' }))

    await goToPage(user, 'My plan')
    expect(taskRow(LETTUCE_FALL_SOW)).toBeUndefined()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Fall Lettuce' }))
    await goToPage(user, 'My plan')
    expect(taskRow(LETTUCE_FALL_SOW)).toHaveTextContent('Aug 12 – Aug 26')
    expect(screen.getByRole('table', { name: 'August 2027' })).toBeInTheDocument()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Fall Lettuce' }))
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

  it('schedules a fall-only crop: fall tasks, no spring ones', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} />)
    setDate(/last spring frost/i, LAST_FROST)
    setDate(/first fall frost/i, FIRST_FROST)
    await user.click(screen.getByRole('checkbox', { name: 'Fall Lettuce' }))
    await goToPage(user, 'My plan')
    expect(taskRow(LETTUCE_FALL_SOW)).toHaveTextContent('Aug 12 – Aug 26')
    expect(taskRow('Lettuce: Direct sow outdoors')).toBeUndefined()
    expect(screen.getByRole('status')).toHaveTextContent('1 planting date for 1 plant.')
  })

  it('loads an older save’s opt-in for an unselected plant as a fall-only crop', () => {
    // Before Spring and Fall were separate, this opt-in was kept but ignored.
    render(
      <App
        storage={storageWith({
          settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
          selectedPlantIds: ['tomato'],
          fallCropPlantIds: ['lettuce'],
        })}
      />,
    )
    expect(taskRow(LETTUCE_FALL_SOW)).toHaveTextContent('Aug 12 – Aug 26')
    expect(taskRow('Lettuce: Direct sow outdoors')).toBeUndefined()
  })

  it('removes the spring tasks but keeps the fall ones when Spring is unticked', async () => {
    const user = userEvent.setup()
    render(
      <App
        storage={storageWith({
          settings: { lastFrost: LAST_FROST, firstFrost: FIRST_FROST },
          selectedPlantIds: ['lettuce'],
          fallCropPlantIds: ['lettuce'],
        })}
      />,
    )
    expect(taskRow('Lettuce: Direct sow outdoors')).toBeDefined()
    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Lettuce' }))
    await goToPage(user, 'My plan')
    expect(taskRow('Lettuce: Direct sow outdoors')).toBeUndefined()
    expect(taskRow(LETTUCE_FALL_SOW)).toBeDefined()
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
