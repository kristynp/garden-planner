// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { WeekView } from './components/WeekView'
import { defaultState, saveState, STORAGE_KEY, type AppState } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  FERTILIZE_OFF,
  goToPage,
  MemoryStorage,
  resetHash,
  scheduleEvents,
  setDate,
  storageWithoutFertilizing,
} from './test-utils'

// Before the schedule, so the week view opens on the week of the earliest to-do start.
const TODAY = '2026-12-04'

// From a 2027-05-19 last frost:
// tomato starts indoors Mar 24 – Apr 7, hardens off May 16 – 25, transplants May 26 – Jun 2;
// pepper starts indoors Mar 10 – 24.
const TOMATO = 'Done Tomato: Start seeds indoors'
const PEPPER = 'Done Pepper: Start seeds indoors'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Storage for a user with a last frost date and these plants, who lands on My plan in the week view. */
function planStorage(plantIds: string[] = ['tomato'], extra: Partial<AppState> = {}): MemoryStorage {
  const storage = storageWithoutFertilizing()
  const state = { ...defaultState(), fertilize: FERTILIZE_OFF }
  saveState(
    {
      ...state,
      settings: { ...state.settings, lastFrost: '2027-05-19' },
      selectedPlantIds: plantIds,
      view: 'week',
      ...extra,
    },
    storage,
  )
  return storage
}

function renderPlan(storage = planStorage(), today = TODAY) {
  const user = userEvent.setup()
  const result = render(<App storage={storage} today={today} />)
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
  return { user, storage, ...result }
}

function weekHeading(): HTMLElement {
  return screen.getByRole('heading', { level: 4, name: /week/i })
}

function groupNames(): string[] {
  return screen.queryAllByRole('heading', { level: 5 }).map((h) => h.textContent ?? '')
}

function rowsOf(tableName: string): string[] {
  return within(screen.getByRole('table', { name: tableName }))
    .getAllByRole('rowheader')
    .map((h) => h.textContent ?? '')
}

function announcement(): HTMLElement {
  return screen.getByTestId('week-announcement')
}

function previousButton(): HTMLElement {
  return screen.getByRole('button', { name: /^Previous week/ })
}

function nextButton(): HTMLElement {
  return screen.getByRole('button', { name: /^Next week/ })
}

function doneBox(name: string): HTMLElement {
  return screen.getByRole('checkbox', { name })
}

function showCompleted(): HTMLElement {
  return screen.getByRole('checkbox', { name: 'Show completed' })
}

describe('view switch', () => {
  it('offers List, Week and Month as pressed/unpressed buttons and remembers the choice', async () => {
    const user = userEvent.setup()
    const storage = storageWithoutFertilizing()
    const first = render(<App storage={storage} today={TODAY} />)
    setDate(/last spring frost/i, '2027-05-19')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')

    const group = screen.getByRole('group', { name: 'Schedule view' })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['List', 'Week', 'Month'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])

    await user.click(within(group).getByRole('button', { name: 'Week' }))
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    expect(weekHeading()).toHaveTextContent('Week of Mar 21 – 27, 2027')
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({ view: 'week' })
    first.unmount()

    render(<App storage={storage} today={TODAY} />)
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true')
    expect(weekHeading()).toHaveTextContent('Week of Mar 21 – 27, 2027')
  })

  it('opens a stored "calendar" view as Month', () => {
    const storage = storageWithoutFertilizing()
    const state = { ...defaultState(), fertilize: FERTILIZE_OFF }
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...state,
        settings: { ...state.settings, lastFrost: '2027-05-19' },
        selectedPlantIds: ['tomato'],
        view: 'calendar',
      }),
    )
    renderPlan(storage)
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('table', { name: 'March 2027' })).toBeInTheDocument()
  })
})

describe('week groups', () => {
  it('lists each task once under Starting this week, Last chance and Still open, in that order', () => {
    // Broccoli hardens off Apr 25 – May 4 and transplants May 5 – 19; carrot is sown Apr 28 – May 12.
    renderPlan(planStorage(['broccoli', 'carrot']), '2027-05-04')
    expect(weekHeading()).toHaveTextContent('This week: May 2 – 8, 2027')
    expect(groupNames()).toEqual([
      'Starting this week',
      'Last chance (window closes this week)',
      'Still open',
    ])
    expect(rowsOf('Starting this week')).toEqual(['Broccoli: Transplant outdoors'])
    expect(rowsOf('Last chance (window closes this week)')).toEqual([
      'Broccoli: Begin hardening off',
    ])
    expect(rowsOf('Still open')).toEqual(['Carrot: Direct sow outdoors'])
    // Same Task / Dates / Done columns as the list.
    const table = screen.getByRole('table', { name: 'Still open' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Task',
      'Dates',
      'Done',
    ])
    expect(within(table).getByRole('cell', { name: 'Apr 28 – May 12' })).toBeInTheDocument()
  })

  it('leaves out empty groups', () => {
    renderPlan(planStorage(['tomato', 'pepper']), '2027-03-22')
    expect(groupNames()).toEqual(['Starting this week', 'Last chance (window closes this week)'])
    expect(rowsOf('Starting this week')).toEqual(['Tomato: Start seeds indoors'])
    expect(rowsOf('Last chance (window closes this week)')).toEqual(['Pepper: Start seeds indoors'])
  })
})

describe('week navigation', () => {
  it('moves by week, announces the range, and stops at both ends of the schedule', async () => {
    const { user } = renderPlan()
    expect(weekHeading()).toHaveTextContent('Week of Mar 21 – 27, 2027')
    expect(announcement()).toHaveAttribute('aria-live', 'polite')
    expect(announcement()).not.toHaveAttribute('role')
    expect(announcement()).toBeEmptyDOMElement()
    // The first week: no earlier tasks.
    expect(previousButton()).toHaveAttribute('aria-disabled', 'true')
    expect(nextButton()).toHaveAttribute('aria-disabled', 'false')
    expect(nextButton()).toHaveAccessibleName('Next week (Mar 28 – Apr 3, 2027)')

    await user.click(previousButton())
    expect(weekHeading()).toHaveTextContent('Week of Mar 21 – 27, 2027')

    await user.click(nextButton())
    expect(weekHeading()).toHaveTextContent('Week of Mar 28 – Apr 3, 2027')
    expect(nextButton()).toHaveFocus()
    await waitFor(() =>
      expect(announcement()).toHaveTextContent('Showing week of Mar 28 – Apr 3, 2027'),
    )
    expect(rowsOf('Still open')).toEqual(['Tomato: Start seeds indoors'])

    await user.click(nextButton())
    // Cleared first, then set, so each change is announced.
    expect(announcement()).toBeEmptyDOMElement()
    await waitFor(() => expect(announcement()).toHaveTextContent('Showing week of Apr 4 – 10, 2027'))
    expect(rowsOf('Last chance (window closes this week)')).toEqual(['Tomato: Start seeds indoors'])

    // On to the last week, which holds the transplant's last day (Wed Jun 2).
    while (nextButton().getAttribute('aria-disabled') === 'false') await user.click(nextButton())
    expect(weekHeading()).toHaveTextContent('Week of May 30 – Jun 5, 2027')
    expect(nextButton()).toHaveFocus()
    await user.click(nextButton())
    expect(weekHeading()).toHaveTextContent('Week of May 30 – Jun 5, 2027')
    expect(previousButton()).toHaveAttribute('aria-disabled', 'false')

    await user.click(previousButton())
    expect(weekHeading()).toHaveTextContent('Week of May 23 – 29, 2027')
    await waitFor(() => expect(announcement()).toHaveTextContent('Showing week of May 23 – 29, 2027'))
  })

  it('ignores Enter and Space on a button at either end, keeping focus and saying nothing', async () => {
    const { user } = renderPlan()
    const settle = () => new Promise((resolve) => setTimeout(resolve, 150))

    // The first week: Previous week is aria-disabled.
    previousButton().focus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    await settle()
    expect(weekHeading()).toHaveTextContent('Week of Mar 21 – 27, 2027')
    expect(announcement()).toBeEmptyDOMElement()
    expect(previousButton()).toHaveFocus()

    // The last week: Next week is aria-disabled.
    while (nextButton().getAttribute('aria-disabled') === 'false') await user.click(nextButton())
    await waitFor(() => expect(announcement()).toHaveTextContent('Showing week of May 30 – Jun 5, 2027'))
    nextButton().focus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    await settle()
    expect(weekHeading()).toHaveTextContent('Week of May 30 – Jun 5, 2027')
    // Not cleared or re-announced: the text is the last real change.
    expect(announcement()).toHaveTextContent('Showing week of May 30 – Jun 5, 2027')
    expect(nextButton()).toHaveFocus()
  })

  it('has only one status role in the card', async () => {
    const { user } = renderPlan()
    await user.click(nextButton())
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('clears the Undo bar when moving to another week', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(TOMATO))
    expect(screen.getByRole('button', { name: /^Undo/ })).toBeInTheDocument()
    await user.click(nextButton())
    expect(screen.queryByRole('button', { name: /^Undo/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('done-status')).toBeEmptyDOMElement()
  })
})

describe('today', () => {
  it('says "This week" in the heading and offers a button back to it', async () => {
    const { user } = renderPlan(planStorage(['tomato']), '2027-03-24')
    expect(weekHeading()).toHaveTextContent('This week: Mar 21 – 27, 2027')
    const thisWeek = screen.getByRole('button', { name: 'This week' })
    expect(thisWeek).toHaveAttribute('aria-disabled', 'true')

    await user.click(nextButton())
    await user.click(nextButton())
    expect(weekHeading()).toHaveTextContent('Week of Apr 4 – 10, 2027')
    expect(thisWeek).toHaveAttribute('aria-disabled', 'false')

    await user.click(thisWeek)
    expect(weekHeading()).toHaveTextContent('This week: Mar 21 – 27, 2027')
    expect(thisWeek).toHaveFocus()
    await waitFor(() =>
      expect(announcement()).toHaveTextContent('Showing this week: Mar 21 – 27, 2027'),
    )
  })

  it('has no This week button when today is outside the schedule', () => {
    renderPlan()
    expect(screen.queryByRole('button', { name: 'This week' })).not.toBeInTheDocument()
  })
})

describe('done tasks in the week view', () => {
  it('hides a checked task, moves focus to the next one, and Undo restores it', async () => {
    const { user } = renderPlan(planStorage(['tomato', 'pepper']), '2027-03-22')
    await user.click(doneBox(TOMATO))
    expect(screen.queryByRole('checkbox', { name: TOMATO })).not.toBeInTheDocument()
    expect(groupNames()).toEqual(['Last chance (window closes this week)'])
    // Across groups: the next task in the week.
    expect(doneBox(PEPPER)).toHaveFocus()
    await waitFor(() =>
      expect(screen.getByTestId('done-status')).toHaveTextContent(
        'Tomato: Start seeds indoors marked done.',
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Undo: Tomato: Start seeds indoors' }))
    expect(doneBox(TOMATO)).not.toBeChecked()
    expect(doneBox(TOMATO)).toHaveFocus()
    expect(rowsOf('Starting this week')).toEqual(['Tomato: Start seeds indoors'])
  })

  it('moves focus to the previous task when the last one is hidden', async () => {
    const { user } = renderPlan(planStorage(['tomato', 'pepper']), '2027-03-22')
    await user.click(doneBox(PEPPER))
    expect(doneBox(TOMATO)).toHaveFocus()
  })

  it('says when nothing is left this week, focuses the heading, and jumps to the next to-do week', async () => {
    const { user } = renderPlan(
      planStorage(['tomato', 'pepper'], { done: ['tomato-startIndoors-2027'] }),
      '2027-03-22',
    )
    await user.click(doneBox(PEPPER))
    expect(screen.getByText('Nothing to do this week.')).toBeInTheDocument()
    expect(weekHeading()).toHaveFocus()
    expect(groupNames()).toEqual([])

    // The next task still to do is tomato hardening off, from Sun May 16.
    const jump = screen.getByRole('button', { name: 'Go to the week of May 16, 2027' })
    await user.click(jump)
    expect(weekHeading()).toHaveTextContent('Week of May 16 – 22, 2027')
    expect(weekHeading()).toHaveFocus()
    expect(rowsOf('Starting this week')).toEqual(['Tomato: Begin hardening off'])
  })

  it('offers no jump button when no later task is left to do', () => {
    renderPlan(
      planStorage(['tomato'], { done: ['tomato-transplant-2027'] }),
      '2027-05-31',
    )
    expect(weekHeading()).toHaveTextContent('This week: May 30 – Jun 5, 2027')
    expect(screen.getByText('Nothing to do this week.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Go to the week/ })).not.toBeInTheDocument()
  })

  it('shows done tasks in a Completed section after Show completed, and unchecking moves them back', async () => {
    const { user } = renderPlan(
      planStorage(['tomato', 'pepper'], { done: ['tomato-startIndoors-2027'] }),
      '2027-03-22',
    )
    expect(screen.queryByRole('heading', { name: 'Completed' })).not.toBeInTheDocument()

    await user.click(showCompleted())
    const completed = screen.getByRole('table', { name: 'Completed' })
    expect(rowsOf('Completed')).toEqual(['Tomato: Start seeds indoors'])
    expect(within(completed).getByRole('checkbox', { name: TOMATO })).toBeChecked()
    // At the bottom, after the Show completed checkbox, as in the list view.
    expect(
      showCompleted().compareDocumentPosition(completed) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(completed.closest('.completed')).toBeInTheDocument()
    // Not mixed into the week's groups.
    expect(groupNames()).toEqual(['Last chance (window closes this week)', 'Completed'])

    await user.click(doneBox(TOMATO))
    expect(rowsOf('Starting this week')).toEqual(['Tomato: Start seeds indoors'])
    expect(screen.queryByRole('table', { name: 'Completed' })).not.toBeInTheDocument()
    // Completed is empty now, so focus falls back to the week heading.
    expect(weekHeading()).toHaveFocus()
  })

  it('keeps the week for Undo when the last task overall is checked', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], { done: ['tomato-hardenOff-2027', 'tomato-transplant-2027'] }),
    )
    await user.click(doneBox(TOMATO))
    expect(screen.getByText(/Nothing left to do/)).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 4, name: /week/i, hidden: true }),
    ).not.toBeVisible()
    expect(showCompleted()).toHaveFocus()

    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(weekHeading()).toBeVisible()
    expect(weekHeading()).toHaveTextContent('Week of Mar 21 – 27, 2027')
    expect(doneBox(TOMATO)).toHaveFocus()
  })
})

describe('week view structure and accessibility', () => {
  function assertHeadingsInOrder() {
    const levels = screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)))
    expect(levels[0]).toBe(1)
    levels.slice(1).forEach((level, i) => expect(level).toBeLessThanOrEqual(levels[i] + 1))
    return levels
  }

  it('puts the week heading (h4) under Plant schedule (h3) and groups (h5) under it', () => {
    renderPlan(
      planStorage(['broccoli', 'carrot'], { done: ['carrot-directSow-2027'], showCompleted: true }),
      '2027-05-04',
    )
    expect(assertHeadingsInOrder()).toEqual([1, 2, 3, 4, 5, 5, 5])
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Plant schedule')
    expect(weekHeading().tagName).toBe('H4')
  })

  it('has no axe violations with tasks', async () => {
    renderPlan(planStorage(['broccoli', 'carrot']), '2027-05-04')
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with nothing to do this week', async () => {
    renderPlan(planStorage(['tomato', 'pepper']), '2027-04-28')
    expect(screen.getByText('Nothing to do this week.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Go to the week/ })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with Show completed on', async () => {
    const { user } = renderPlan(
      planStorage(['tomato', 'pepper'], { done: ['tomato-startIndoors-2027'], showCompleted: true }),
      '2027-03-22',
    )
    expect(screen.getByRole('table', { name: 'Completed' })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
    await user.click(doneBox(PEPPER))
    await waitFor(() => expect(screen.getByTestId('done-status')).toHaveTextContent('marked done.'))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with no plan yet', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Week' }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })
})

// Rendered on its own: through the app, events only change on Setup, which unmounts the view.
describe('week view when its events change while mounted', () => {
  const props = { today: TODAY, done: new Set<string>(), showCompleted: false, onDoneChange: () => {} }

  it('resets the week when the shown week leaves the range', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<WeekView events={scheduleEvents(['tomato'], '2027-05-19')} {...props} />)
    await user.click(nextButton())
    expect(weekHeading()).toHaveTextContent('Week of Mar 28 – Apr 3, 2027')

    rerender(<WeekView events={scheduleEvents(['tomato'], '2028-05-19')} {...props} />)
    expect(weekHeading()).toHaveTextContent('Week of Mar 19 – 25, 2028')
  })

  it('keeps the shown week when it is still inside the new range', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<WeekView events={scheduleEvents(['tomato'], '2027-05-19')} {...props} />)
    await user.click(nextButton())
    rerender(<WeekView events={scheduleEvents(['tomato', 'pepper'], '2027-05-19')} {...props} />)
    expect(weekHeading()).toHaveTextContent('Week of Mar 28 – Apr 3, 2027')
  })
})
