// @vitest-environment jsdom
// The garden-wide "Fertilize garden" reminders: the Setup settings, the task in each plan
// view with its tips, done state, and accessibility.
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { formatWeekdayDate } from './lib/calendar'
import { defaultState, saveState, STORAGE_KEY, type AppState, type ViewMode } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
} from './test-utils'

const LAST_FROST = '2027-05-19'
// In the week of the first reminder, so the week view opens on it.
const TODAY = '2027-05-18'
const TIPS =
  'Mix liquid feed at half strength unless the label says otherwise. Heavy feeders, give these the most: Tomato. Go light or skip: Carrot.'
const FIRST_KEY = 'garden-fertilize-2027-05-19'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Tomato (heavy), carrot (light) and lettuce (moderate), reminders at the defaults. */
function planStorage(view: ViewMode = 'list', extra: Partial<AppState> = {}): MemoryStorage {
  const storage = new MemoryStorage()
  const state = defaultState()
  saveState(
    {
      ...state,
      settings: { lastFrost: LAST_FROST },
      selectedPlantIds: ['tomato', 'carrot', 'lettuce'],
      view,
      ...extra,
    },
    storage,
  )
  return storage
}

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

function renderApp(storage: MemoryStorage, hash = '') {
  if (hash) window.history.replaceState(null, '', hash)
  const user = userEvent.setup()
  render(<App storage={storage} today={TODAY} />)
  return user
}

function fertilizeRows(container: HTMLElement = document.body): HTMLElement[] {
  return within(container).queryAllByRole('rowheader', { name: 'Fertilize garden' })
}

function tipsToggle(row: HTMLElement): HTMLElement {
  return within(row).getByRole('button', { name: /^Tips\b/ })
}

function panelOf(toggle: HTMLElement): HTMLElement {
  const id = toggle.getAttribute('aria-controls')
  const panel = id ? document.getElementById(id) : null
  if (!panel) throw new Error('no tips panel')
  return panel
}

function weeksField(): HTMLElement {
  return screen.getByRole('spinbutton', { name: 'Fertilize every weeks' })
}

describe('fertilizing settings on Setup', () => {
  it('shows a checked reminder checkbox and a 2-week interval by default', () => {
    renderApp(new MemoryStorage())
    const group = screen.getByRole('group', { name: 'Fertilizing' })
    expect(within(group).getByRole('checkbox', { name: 'Remind me to fertilize' })).toBeChecked()
    const weeks = weeksField()
    expect(weeks).toHaveValue(2)
    expect(weeks).toHaveAttribute('min', '1')
    expect(weeks).toHaveAttribute('max', '8')
    expect(weeks).not.toHaveAttribute('aria-invalid')
    expect(weeks).toHaveAccessibleDescription(/last spring frost until 6 weeks before/)
  })

  it('shows a text error tied to the field for an interval outside 1 to 8, keeping the last valid one', async () => {
    const storage = planStorage()
    const user = renderApp(storage, '#setup')
    const weeks = weeksField()
    await user.clear(weeks)
    // Clearing to type a new number is not an error yet.
    expect(weeks).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText(/Enter a whole number/)).not.toBeInTheDocument()

    await user.type(weeks, '9')
    expect(weeks).toHaveAttribute('aria-invalid', 'true')
    const error = screen.getByText('Enter a whole number of weeks from 1 to 8.')
    expect(weeks.getAttribute('aria-describedby')?.split(' ')).toContain(error.id)
    expect(weeks).toHaveAccessibleDescription(/Enter a whole number of weeks from 1 to 8\./)
    // Announced politely as it appears.
    expect(error).toHaveAttribute('aria-live', 'polite')
    expect(stored(storage).fertilize.everyWeeks).toBe(2)
    expect(await axeViolations()).toEqual([])

    await user.clear(weeks)
    await user.type(weeks, '4')
    expect(weeks).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText(/Enter a whole number/)).not.toBeInTheDocument()
    expect(stored(storage).fertilize.everyWeeks).toBe(4)

    // An empty field is an error once the user leaves it.
    await user.clear(weeks)
    await user.tab()
    expect(weeks).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Enter a whole number of weeks from 1 to 8.')).toBeInTheDocument()
    expect(stored(storage).fertilize.everyWeeks).toBe(4)
  })

  it('accepts the bounds 1 and 8', async () => {
    const storage = planStorage()
    const user = renderApp(storage, '#setup')
    for (const value of ['1', '8']) {
      await user.clear(weeksField())
      await user.type(weeksField(), value)
      expect(weeksField()).not.toHaveAttribute('aria-invalid')
      expect(stored(storage).fertilize.everyWeeks).toBe(Number(value))
    }
  })

  it('changes the plan when the interval changes', async () => {
    const storage = planStorage()
    const user = renderApp(storage, '#setup')
    await user.clear(weeksField())
    await user.type(weeksField(), '8')
    await goToPage(user, 'My plan')
    // May 19 and Jul 14; the next (Sep 8) is after Aug 31.
    expect(screen.getByRole('status')).toHaveTextContent('Plus 2 fertilizing reminders.')
    expect(fertilizeRows()).toHaveLength(2)
  })

  it('removes every reminder when turned off, and saves that', async () => {
    const storage = planStorage()
    const user = renderApp(storage, '#setup')
    await user.click(screen.getByRole('checkbox', { name: 'Remind me to fertilize' }))
    expect(stored(storage).fertilize).toEqual({ enabled: false, everyWeeks: 2 })
    await goToPage(user, 'My plan')
    expect(fertilizeRows()).toHaveLength(0)
    expect(screen.getByRole('status')).not.toHaveTextContent('fertilizing')
  })

  it('has no axe violations on Setup', async () => {
    renderApp(planStorage(), '#setup')
    expect(await axeViolations()).toEqual([])
  })
})

describe('Fertilize garden in My plan', () => {
  it('lists one task per reminder, each on its own date, with the count in the summary', () => {
    renderApp(planStorage())
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
    // May 19 to Aug 25, every 2 weeks.
    expect(fertilizeRows()).toHaveLength(8)
    expect(screen.getByRole('status')).toHaveTextContent('Plus 8 fertilizing reminders.')
    const [first] = fertilizeRows(screen.getByRole('table', { name: 'May 2027' }))
    expect(first.closest('tr')).toHaveTextContent('May 19')
    // The whole label is the task name; no plant name in front.
    expect(first).toHaveTextContent(/^Fertilize garden/)
    expect(within(first.closest('tr') as HTMLElement).getByRole('checkbox')).toHaveAccessibleName(
      'Done Fertilize garden',
    )
  })

  it('has a Tips toggle that shows which garden plants are heavy and light feeders', async () => {
    const user = renderApp(planStorage())
    const [row] = fertilizeRows()
    const toggle = tipsToggle(row)
    expect(toggle).toHaveAccessibleName('Tips for fertilizing')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const panel = panelOf(toggle)
    expect(panel).not.toBeVisible()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toBeVisible()
    expect(panel).toHaveTextContent(TIPS)
    expect(row).toContainElement(panel)
    // The row header is named by the task only, not the tips.
    expect(row).toHaveAccessibleName('Fertilize garden')
    expect(await axeViolations()).toEqual([])
  })

  it('marks one reminder done without touching the others, and announces it', async () => {
    const storage = planStorage()
    const user = renderApp(storage)
    const [first] = fertilizeRows()
    await user.click(within(first.closest('tr') as HTMLElement).getByRole('checkbox'))
    expect(stored(storage).done).toEqual([FIRST_KEY])
    expect(fertilizeRows()).toHaveLength(7)
    await waitFor(() =>
      expect(screen.getByTestId('done-status')).toHaveTextContent('Fertilize garden marked done.'),
    )
    // Focus moves on to the next task in the list, never to the page.
    expect(document.activeElement).toHaveAttribute('data-task-key')
    expect(screen.getByRole('button', { name: 'Undo: Fertilize garden' })).toBeInTheDocument()
  })

  it('shows a done reminder under Completed without a Tips toggle, after a reload', () => {
    renderApp(planStorage('list', { done: [FIRST_KEY], showCompleted: true }))
    const completed = screen.getByRole('table', { name: 'Completed' })
    const [row] = fertilizeRows(completed)
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
    expect(within(row.closest('tr') as HTMLElement).getByRole('checkbox')).toBeChecked()
    expect(fertilizeRows()).toHaveLength(8)
  })

  it('adds no reminders to an empty garden', () => {
    renderApp(planStorage('list', { selectedPlantIds: [] }), '#plan')
    expect(fertilizeRows()).toHaveLength(0)
    expect(screen.getByRole('status')).toHaveTextContent('Pick at least one plant')
  })
})

describe('Fertilize garden in the week and month views', () => {
  it('lists the reminder under Starting this week, with its tips', async () => {
    const user = renderApp(planStorage('week'))
    expect(screen.getByRole('heading', { level: 4, name: /^This week: May 16 – 22, 2027/ })).toBeInTheDocument()
    const starting = screen.getByRole('table', { name: 'Starting this week' })
    const [row] = fertilizeRows(starting)
    await user.click(tipsToggle(row))
    expect(panelOf(tipsToggle(row))).toHaveTextContent(TIPS)
    expect(await axeViolations()).toEqual([])
  })

  it('shows a Fertilize chip on the day and the task in its details', async () => {
    const user = renderApp(planStorage('month'))
    const name = formatWeekdayDate(LAST_FROST)
    const dayButton = screen.getByRole('button', { name: (n) => n.startsWith(name) })
    const chip = within(dayButton).getByText('Fertilize').closest('.chip')
    expect(chip).toHaveClass('chip-fertilize')
    expect(dayButton).toHaveAccessibleName(/\b\d+ tasks?\b/)

    await user.click(dayButton)
    expect(screen.getByTestId('day-announcement')).toHaveTextContent(`Tasks for ${name}: 2 to do.`)
    const [row] = fertilizeRows(screen.getByRole('table', { name: `Tasks for ${name}` }))
    expect(tipsToggle(row)).toHaveAccessibleName('Tips for fertilizing')
    expect(await axeViolations()).toEqual([])
  })
})
