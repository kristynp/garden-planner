// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { formatWeekdayDate } from './lib/calendar'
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

// Outside the schedule, so the calendar opens on the first event month (March 2027).
const TODAY = '2026-12-04'

// Tomato from a 2027-05-19 last frost: start indoors Mar 24 – Apr 7,
// harden off in May, transplant in May.
// Each checkbox is named by the Done column header plus its row's task.
const START = 'Done Tomato: Start seeds indoors'
const HARDEN = 'Done Tomato: Begin hardening off'
const TRANSPLANT = 'Done Tomato: Transplant outdoors'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

/** Storage for a user with a last frost date and these plants, who lands on My plan. */
function planStorage(plantIds: string[] = ['tomato'], extra: Partial<AppState> = {}): MemoryStorage {
  const storage = storageWithoutFertilizing()
  const state = { ...defaultState(), fertilize: FERTILIZE_OFF }
  saveState(
    {
      ...state,
      settings: { ...state.settings, lastFrost: '2027-05-19' },
      selectedPlantIds: plantIds,
      ...extra,
    },
    storage,
  )
  return storage
}

function renderPlan(storage = planStorage()) {
  const user = userEvent.setup()
  const result = render(<App storage={storage} today={TODAY} />)
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('My plan')
  return { user, storage, ...result }
}

function doneBox(name: string): HTMLElement {
  return screen.getByRole('checkbox', { name })
}

function summary(): HTMLElement {
  return screen.getByRole('status')
}

/** The non-live progress line beside the summary, if shown. */
function progress(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.progress')
}

/** The Completed section at the end of the list view, if shown. */
function completedSection(): HTMLElement | null {
  return screen.queryByRole('heading', { level: 4, name: 'Completed' })?.parentElement ?? null
}

function doneStatus(): HTMLElement {
  return screen.getByTestId('done-status')
}

function showCompleted(): HTMLElement {
  return screen.getByRole('checkbox', { name: 'Show completed' })
}

function stored(storage: MemoryStorage): AppState {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') as AppState
}

/** The day button for an IsoDate; its accessible name starts with e.g. "Wed, Mar 24, 2027". */
function day(date: string): HTMLElement {
  const name = formatWeekdayDate(date)
  return screen.getByRole('button', { name: (n) => n.startsWith(name) })
}

/** The month grid; the list view and day details use other (task) tables. */
function grid(): HTMLTableElement | null {
  return document.querySelector<HTMLTableElement>('table.month-grid')
}

function caption(): string {
  return grid()?.querySelector('caption')?.textContent ?? ''
}

function dayDetails(): HTMLElement {
  const region = document.querySelector<HTMLElement>('.day-details')
  if (!region) throw new Error('no day details')
  return region
}

describe('done checkboxes in the list', () => {
  it('shows each month as a Task, Dates, Done table with a checkbox named by its column and row', () => {
    renderPlan()
    const march = screen.getByRole('table', { name: 'March 2027' })
    expect(within(march).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Task',
      'Dates',
      'Done',
    ])
    for (const header of within(march).getAllByRole('columnheader')) {
      expect(header).toHaveAttribute('scope', 'col')
    }
    const rowHeader = within(march).getByRole('rowheader', { name: 'Tomato: Start seeds indoors' })
    expect(rowHeader).toHaveAttribute('scope', 'row')
    expect(rowHeader.querySelector('strong')).toHaveTextContent('Tomato')

    const row = rowHeader.closest('tr')
    if (!row) throw new Error('no row')
    const cells = within(row).getAllByRole('cell')
    expect(cells[0]).toHaveTextContent('Mar 24 – Apr 7')
    // The Done cell holds only the checkbox: no per-row "Done" text.
    expect(cells[1]).toHaveTextContent(/^$/)
    expect(within(cells[1]).getByRole('checkbox')).toBe(doneBox(START))

    const boxes = screen.getAllByRole('checkbox', { name: /^Done / })
    expect(boxes).toEqual([doneBox(START), doneBox(HARDEN), doneBox(TRANSPLANT)])
    for (const box of boxes) {
      // Labelled by the visible column header, then the row's task: unique per row.
      const [headerId] = (box.getAttribute('aria-labelledby') ?? '').split(' ')
      expect(document.getElementById(headerId)).toHaveTextContent('Done')
      expect(document.getElementById(headerId)).toHaveAttribute('scope', 'col')
      expect(box).not.toBeChecked()
    }
    expect(new Set(boxes.map((b) => b.getAttribute('aria-labelledby'))).size).toBe(3)
  })

  it('hides a checked task, drops its empty month, and updates the summary and storage', async () => {
    const { user, storage } = renderPlan()
    expect(summary()).toHaveTextContent('3 planting dates for 1 plant.')
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()

    await user.click(doneBox(START))
    expect(screen.queryByRole('checkbox', { name: START })).not.toBeInTheDocument()
    // March only had that task.
    expect(screen.queryByRole('heading', { name: 'March 2027' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'May 2027' })).toBeInTheDocument()
    // The live summary stays schedule-level; the done count is in a separate, non-live line.
    expect(summary()).toHaveTextContent('3 planting dates for 1 plant.')
    expect(summary()).not.toHaveTextContent('done')
    expect(progress()).toHaveTextContent('1 task done, 2 to do.')
    expect(progress()?.closest('[aria-live]')).toBeNull()
    expect(stored(storage).done).toEqual(['tomato-startIndoors-2027'])
  })

  it('announces the change politely and offers Undo, which restores and focuses the task', async () => {
    const { user } = renderPlan()
    expect(doneStatus()).toHaveAttribute('aria-live', 'polite')
    expect(doneStatus()).not.toHaveAttribute('role')
    expect(doneStatus()).toBeEmptyDOMElement()

    await user.click(doneBox(START))
    await waitFor(() =>
      expect(doneStatus()).toHaveTextContent('Tomato: Start seeds indoors marked done.'),
    )
    const undo = screen.getByRole('button', { name: 'Undo: Tomato: Start seeds indoors' })
    expect(undo).toHaveTextContent(/^Undo/)

    await user.click(undo)
    expect(doneBox(START)).not.toBeChecked()
    expect(doneBox(START)).toHaveFocus()
    expect(screen.queryByRole('button', { name: /^Undo/ })).not.toBeInTheDocument()
    expect(progress()).toBeNull()
    await waitFor(() =>
      expect(doneStatus()).toHaveTextContent('Tomato: Start seeds indoors marked not done.'),
    )
  })

  it('re-announces the same message by clearing it first', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await waitFor(() => expect(doneStatus()).toHaveTextContent('marked done.'))
    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    await waitFor(() => expect(doneStatus()).toHaveTextContent('marked not done.'))

    await user.click(doneBox(START))
    expect(doneStatus()).toBeEmptyDOMElement()
    await waitFor(() =>
      expect(doneStatus()).toHaveTextContent('Tomato: Start seeds indoors marked done.'),
    )
  })
})

describe('focus after hiding a task', () => {
  it('moves to the next task, even in the next month', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    expect(doneBox(HARDEN)).toHaveFocus()
  })

  it('moves to the previous task when the last one is hidden', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(TRANSPLANT))
    expect(doneBox(HARDEN)).toHaveFocus()
  })

  it('falls back to Show completed when no task is left, and never lands on body', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    expect(document.activeElement).not.toBe(document.body)
    await user.click(doneBox(HARDEN))
    expect(doneBox(TRANSPLANT)).toHaveFocus()
    await user.click(doneBox(TRANSPLANT))
    expect(showCompleted()).toHaveFocus()
    expect(document.activeElement).not.toBe(document.body)
  })

  it('moves to the next task to do when Show completed is on, as the task moves to Completed', async () => {
    const { user } = renderPlan()
    await user.click(showCompleted())
    await user.click(doneBox(START))
    expect(doneBox(START)).toBeChecked()
    expect(completedSection()).toContainElement(doneBox(START))
    expect(doneBox(HARDEN)).toHaveFocus()
  })
})

describe('all tasks done', () => {
  it('says so with a hint, shows no empty list, and explains the missing download', async () => {
    renderPlan(
      planStorage(['tomato'], {
        done: ['tomato-startIndoors-2027', 'tomato-hardenOff-2027', 'tomato-transplant-2027'],
      }),
    )
    expect(summary()).toHaveTextContent('3 planting dates for 1 plant.')
    expect(progress()).toHaveTextContent('All 3 tasks are done.')
    const message = screen.getByText(
      'Nothing left to do. Turn on Show completed below to see your done tasks.',
    )
    // "below" is true: the Show completed checkbox follows the message.
    expect(
      message.compareDocumentPosition(showCompleted()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /^Done / })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download calendar file/ })).not.toBeInTheDocument()
    expect(
      screen.getByText('Every task is done, so there is no calendar file to download.'),
    ).toBeInTheDocument()
  })

  it('shows no empty grid in the calendar view', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], {
        done: ['tomato-startIndoors-2027', 'tomato-hardenOff-2027', 'tomato-transplant-2027'],
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Month' }))
    // Kept mounted for Undo, but hidden.
    expect(grid()).not.toBeVisible()
    expect(screen.getByText(/Nothing left to do/)).toBeInTheDocument()
  })
})

describe('show completed', () => {
  it('reveals done tasks in a Completed section after all months, struck through, and is saved', async () => {
    const { user, storage, unmount } = renderPlan()
    expect(showCompleted()).not.toBeChecked()
    expect(completedSection()).toBeNull()
    await user.click(doneBox(TRANSPLANT))
    await user.click(doneBox(START))

    await user.click(showCompleted())
    expect(stored(storage).showCompleted).toBe(true)
    const section = completedSection()
    if (!section) throw new Error('no Completed section')
    // After the months and after the Show completed checkbox, with a divider (class) above.
    expect(section).toHaveClass('completed')
    const may = screen.getByRole('heading', { name: 'May 2027' })
    expect(may.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      showCompleted().compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // Done tasks are never mixed into the months; March only had a done task.
    expect(screen.queryByRole('heading', { name: 'March 2027' })).not.toBeInTheDocument()
    expect(may.parentElement).not.toContainElement(doneBox(TRANSPLANT))
    // Ordered by date, checked and struck through, in the table named "Completed"; the
    // rows don't repeat the word.
    const boxes = within(section).getAllByRole('checkbox')
    expect(boxes).toEqual([doneBox(START), doneBox(TRANSPLANT)])
    for (const box of boxes) {
      expect(box).toBeChecked()
      expect(box.closest('table')).toHaveAccessibleName('Completed')
      expect(box.closest('tr')).toHaveClass('event-done')
      expect(box.closest('tr')).not.toHaveTextContent('Completed')
    }
    expect(doneBox(HARDEN).closest('tr')).not.toHaveClass('event-done')

    unmount()
    render(<App storage={storage} today={TODAY} />)
    expect(showCompleted()).toBeChecked()
    expect(doneBox(START)).toBeChecked()
  })

  it('unchecking a completed task moves it back, announces it, and moves focus within Completed', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], {
        done: ['tomato-startIndoors-2027', 'tomato-transplant-2027'],
        showCompleted: true,
      }),
    )
    await user.click(doneBox(START))
    expect(doneBox(START)).not.toBeChecked()
    expect(completedSection()).not.toContainElement(doneBox(START))
    // Next in the Completed list.
    expect(doneBox(TRANSPLANT)).toHaveFocus()
    expect(screen.queryByRole('button', { name: /^Undo/ })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(doneStatus()).toHaveTextContent('Tomato: Start seeds indoors marked not done.'),
    )
  })
})

describe('done state persistence', () => {
  it('survives a remount', async () => {
    const { user, storage, unmount } = renderPlan()
    await user.click(doneBox(START))
    unmount()
    render(<App storage={storage} today={TODAY} />)
    expect(screen.queryByRole('checkbox', { name: START })).not.toBeInTheDocument()
    expect(doneBox(HARDEN)).toBeInTheDocument()
  })

  it('survives moving the last frost date a few days', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await goToPage(user, 'Setup')
    setDate(/last spring frost/i, '2027-05-23')
    await goToPage(user, 'My plan')
    expect(screen.queryByRole('checkbox', { name: START })).not.toBeInTheDocument()
    expect(progress()).toHaveTextContent('1 task done, 2 to do.')
  })

  it('treats a start moved into another year as a new task', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await goToPage(user, 'Setup')
    // Last frost Feb 1, 2027: starting indoors moves to December 2026.
    setDate(/last spring frost/i, '2027-02-01')
    await goToPage(user, 'My plan')
    expect(doneBox(START)).not.toBeChecked()
    expect(progress()).toBeNull()
  })
})

describe('done tasks in the calendar', () => {
  async function openCalendar(storage = planStorage()) {
    const result = renderPlan(storage)
    await result.user.click(screen.getByRole('button', { name: 'Month' }))
    expect(caption()).toBe('March 2027')
    return result
  }

  it('hides a task checked in day details from the chips, counts and details', async () => {
    const { user } = await openCalendar()
    expect(day('2027-03-24')).toHaveTextContent('Tomato Start')
    expect(day('2027-03-24')).toHaveAccessibleName(/1 task/)

    await user.click(day('2027-03-24'))
    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))

    for (const date of ['2027-03-24', '2027-03-31']) {
      expect(day(date)).not.toHaveTextContent('Tomato')
      expect(day(date)).not.toHaveAccessibleName(/\d+ tasks?\b/)
      expect(day(date).querySelector('.day-count')).toBeNull()
    }
    expect(within(dayDetails()).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(dayDetails()).toHaveTextContent('Nothing left to do on this day. 1 done task hidden.')
    // The last task in the shown month was checked off; the month stays put.
    expect(caption()).toBe('March 2027')
  })

  it('moves focus to the day heading when the day has no shown task left', async () => {
    const { user } = await openCalendar()
    await user.click(day('2027-03-24'))
    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))
    expect(screen.getByRole('heading', { name: 'Tasks for Wed, Mar 24, 2027' })).toHaveFocus()
  })

  it('moves focus to the next task in day details, then the previous', async () => {
    // Basil, pepper and tomato all have tasks on Mar 24 (catalog order: basil first).
    const { user } = await openCalendar(planStorage(['tomato', 'basil', 'pepper']))
    await user.click(day('2027-03-24'))
    // Precondition: at least three tasks that day, so both directions can be checked.
    expect(within(dayDetails()).getAllByRole('checkbox').length).toBeGreaterThanOrEqual(3)

    await user.click(within(dayDetails()).getByRole('checkbox', { name: 'Done Basil: Start seeds indoors' }))
    expect(within(dayDetails()).getByRole('checkbox', { name: START })).toHaveFocus()

    const boxes = within(dayDetails()).getAllByRole('checkbox')
    const last = boxes[boxes.length - 1]
    const previous = boxes[boxes.length - 2]
    await user.click(last)
    expect(previous).toHaveFocus()
    expect(dayDetails()).toHaveTextContent('2 done tasks hidden.')
  })

  it('Undo from day details restores the task there and focuses it', async () => {
    const { user } = await openCalendar()
    await user.click(day('2027-03-24'))
    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))
    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(within(dayDetails()).getByRole('checkbox', { name: START })).toHaveFocus()
    expect(day('2027-03-24')).toHaveTextContent('Tomato Start')
  })

  it('keeps the month and selected day when the last task overall is checked, for Undo', async () => {
    const { user } = await openCalendar(
      planStorage(['tomato'], { done: ['tomato-hardenOff-2027', 'tomato-transplant-2027'] }),
    )
    await user.click(day('2027-03-24'))
    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))
    // Every task is done: no grid, and focus falls back to Show completed.
    // Kept mounted for Undo, but hidden.
    expect(grid()).not.toBeVisible()
    expect(showCompleted()).toHaveFocus()

    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(caption()).toBe('March 2027')
    expect(within(dayDetails()).getByRole('checkbox', { name: START })).toHaveFocus()
  })

  it('shows done chips and details with a marker when Show completed is on', async () => {
    const { user } = await openCalendar(
      planStorage(['tomato'], { done: ['tomato-startIndoors-2027'] }),
    )
    expect(day('2027-03-24')).not.toHaveTextContent('Tomato')
    await user.click(day('2027-03-24'))
    expect(dayDetails()).toHaveTextContent('1 done task hidden.')

    await user.click(showCompleted())
    const chip = day('2027-03-24').querySelector('.chip')
    expect(chip).toHaveClass('chip-done')
    expect(chip).toHaveTextContent('✓ Tomato Start (done)')
    expect(day('2027-03-24')).toHaveAccessibleName(/1 task, 1 done/)
    const box = within(dayDetails()).getByRole('checkbox', { name: START })
    expect(box).toBeChecked()
    expect(box.closest('table')).toHaveAccessibleName('Completed')
    expect(box.closest('tr')).not.toHaveTextContent('Completed')
    expect(within(dayDetails()).getByRole('heading', { level: 5, name: 'Completed' })).toBeInTheDocument()
    expect(dayDetails()).not.toHaveTextContent('hidden')
  })
})

describe('done tasks accessibility', () => {
  it('has no axe violations with some done, in the list and the calendar', async () => {
    const { user } = renderPlan(
      planStorage(['tomato', 'basil'], { done: ['tomato-startIndoors-2027'] }),
    )
    expect(await axeViolations()).toEqual([])
    await user.click(doneBox('Done Basil: Start seeds indoors'))
    await waitFor(() => expect(doneStatus()).toHaveTextContent('marked done.'))
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(day('2027-03-24'))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with all done', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], {
        done: ['tomato-startIndoors-2027', 'tomato-hardenOff-2027', 'tomato-transplant-2027'],
      }),
    )
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with Show completed on', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], { done: ['tomato-startIndoors-2027'], showCompleted: true }),
    )
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(day('2027-03-24'))
    expect(await axeViolations()).toEqual([])
  })
})

describe('table layout', () => {
  it('puts the Done checkbox in the last column, after the task and its dates', () => {
    renderPlan()
    const row = doneBox(START).closest('tr')
    if (!row) throw new Error('no row')
    expect(row.lastElementChild).toHaveClass('done-cell')
    expect(row.lastElementChild).toContainElement(doneBox(START))
    expect(row.firstElementChild).toHaveTextContent('Tomato: Start seeds indoors')
  })

  it('uses the same table for the Completed section, without repeating the word per row', async () => {
    renderPlan(planStorage(['tomato'], { done: ['tomato-startIndoors-2027'], showCompleted: true }))
    const table = screen.getByRole('table', { name: 'Completed' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Task',
      'Dates',
      'Done',
    ])
    const rowHeader = within(table).getByRole('rowheader')
    expect(rowHeader).toHaveTextContent(/^Tomato: Start seeds indoors$/)
    expect(rowHeader.querySelector('.task-name')).toBeInTheDocument()
    expect(within(table).getByRole('checkbox', { name: START })).toBeChecked()
  })
})

describe('day details announcements', () => {
  async function openDay(storage = planStorage(['tomato', 'basil'])) {
    const result = renderPlan(storage)
    await result.user.click(screen.getByRole('button', { name: 'Month' }))
    await result.user.click(day('2027-03-24'))
    return result
  }

  it('keeps the checkboxes out of any live region', async () => {
    await openDay()
    const boxes = within(dayDetails()).getAllByRole('checkbox')
    expect(boxes.length).toBeGreaterThan(0)
    for (const box of boxes) expect(box.closest('[aria-live]')).toBeNull()
  })

  it('announces the chosen day once, and not again when a task is checked', async () => {
    const { user } = await openDay()
    const announcement = screen.getByTestId('day-announcement')
    expect(announcement).toHaveTextContent('Tasks for Wed, Mar 24, 2027: 2 to do.')

    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))
    expect(announcement).toHaveTextContent('Tasks for Wed, Mar 24, 2027: 2 to do.')

    await user.click(day('2027-03-25'))
    expect(announcement).toHaveTextContent('Tasks for Thu, Mar 25, 2027: 1 to do, 1 done.')
  })

  it('lists tasks to do first, then done ones under a Completed subheading', async () => {
    const { user } = await openDay(
      planStorage(['tomato', 'basil'], { done: ['basil-startIndoors-2027'], showCompleted: true }),
    )
    const todo = within(dayDetails()).getByRole('table', { name: 'Tasks for Wed, Mar 24, 2027' })
    const completed = within(dayDetails()).getByRole('table', { name: 'Completed' })
    expect(within(todo).getAllByRole('rowheader').map((h) => h.textContent)).toEqual([
      'Tomato: Start seeds indoors',
    ])
    // Named by the task only.
    const completedRows = within(completed).getAllByRole('rowheader')
    expect(completedRows).toHaveLength(1)
    expect(completedRows[0]).toHaveAccessibleName('Basil: Start seeds indoors')
    expect(completedRows[0].querySelector('.task-name')).toHaveTextContent(
      'Basil: Start seeds indoors',
    )
    // To do first, then the Completed subheading and its table.
    expect(todo.compareDocumentPosition(completed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const sub = within(dayDetails()).getByRole('heading', { level: 5, name: 'Completed' })

    // Checking the to-do task moves it under Completed; focus falls back to the day heading.
    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))
    expect(screen.getByRole('heading', { name: 'Tasks for Wed, Mar 24, 2027' })).toHaveFocus()
    expect(sub.parentElement).toContainElement(
      within(dayDetails()).getByRole('checkbox', { name: START }),
    )
  })

  it('keeps headings in order with the Completed subheading', async () => {
    await openDay(
      planStorage(['tomato'], { done: ['tomato-startIndoors-2027'], showCompleted: true }),
    )
    const levels = screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)))
    expect(levels[0]).toBe(1)
    levels.slice(1).forEach((level, i) => expect(level).toBeLessThanOrEqual(levels[i] + 1))
    expect(levels).toContain(5)
  })
})

describe('done bar', () => {
  function bar(): HTMLElement | null {
    return document.querySelector<HTMLElement>('.done-bar')
  }

  function barHeight(): string {
    return document.documentElement.style.getPropertyValue('--done-bar-height')
  }

  it('shows after "marked done" with Undo and Close, and pads the page while shown', async () => {
    const { user } = renderPlan()
    expect(bar()).toBeNull()
    expect(barHeight()).toBe('')

    await user.click(doneBox(START))
    const shown = bar()
    if (!shown) throw new Error('no bar')
    expect(shown).toHaveTextContent('Tomato: Start seeds indoors marked done.')
    expect(within(shown).getByRole('button', { name: 'Undo: Tomato: Start seeds indoors' })).toBeInTheDocument()
    expect(within(shown).getByRole('button', { name: 'Close message' })).toHaveTextContent('Close')
    // Set from the measured height (0px in jsdom, which has no layout).
    expect(barHeight()).toMatch(/^\d+(\.\d+)?px$/)
    // Last in the card, so it follows the tasks in reading and tab order.
    const card = screen.getByRole('region', { name: 'Plant schedule' })
    expect(card.lastElementChild).toBe(shown)
  })

  it('has exactly one live region for done changes, outside the visible bar', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await waitFor(() => expect(doneStatus()).toHaveTextContent('marked done.'))
    expect(doneStatus()).toHaveClass('visually-hidden')
    expect(bar()?.closest('[aria-live]')).toBeNull()
    expect(bar()?.querySelector('[aria-live]')).toBeNull()
    const card = screen.getByRole('region', { name: 'Plant schedule' })
    const live = [...card.querySelectorAll('[aria-live]')].filter((el) =>
      el.textContent?.includes('marked done'),
    )
    expect(live).toEqual([doneStatus()])
  })

  it('shows no bar after "marked not done", but still announces it', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], { done: ['tomato-startIndoors-2027'], showCompleted: true }),
    )
    await user.click(doneBox(START))
    await waitFor(() =>
      expect(doneStatus()).toHaveTextContent('Tomato: Start seeds indoors marked not done.'),
    )
    expect(bar()).toBeNull()
    expect(barHeight()).toBe('')
  })

  it('removes the bar and padding after Undo', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(bar()).toBeNull()
    expect(barHeight()).toBe('')
    expect(doneBox(START)).toHaveFocus()
  })

  it('closes with Close, returning focus to the last task checkbox used', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    // Focus moved to the next task; the user then goes to the bar.
    expect(doneBox(HARDEN)).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Close message' }))
    expect(bar()).toBeNull()
    expect(barHeight()).toBe('')
    expect(doneBox(HARDEN)).toHaveFocus()
    expect(doneStatus()).toBeEmptyDOMElement()
  })

  it('closes to the Show completed checkbox when no task checkbox is left', async () => {
    const { user } = renderPlan(
      planStorage(['tomato'], { done: ['tomato-startIndoors-2027', 'tomato-hardenOff-2027'] }),
    )
    await user.click(doneBox(TRANSPLANT))
    expect(showCompleted()).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Close message' }))
    expect(showCompleted()).toHaveFocus()
    expect(document.activeElement).not.toBe(document.body)
  })

  it('replaces Undo when another task is checked', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await user.click(doneBox(HARDEN))
    expect(screen.getAllByRole('button', { name: /^Undo/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: /^Undo/ })).toHaveAccessibleName(
      'Undo: Tomato: Begin hardening off',
    )
  })

  it.each([
    ['the view switch', (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole('button', { name: 'Month' }))],
    ['Show completed', (user: ReturnType<typeof userEvent.setup>) => user.click(showCompleted())],
  ])('is cleared by %s', async (_label, act) => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await waitFor(() => expect(doneStatus()).toHaveTextContent('marked done.'))
    await act(user)
    expect(doneStatus()).toBeEmptyDOMElement()
    expect(bar()).toBeNull()
    expect(barHeight()).toBe('')
  })

  it('is cleared by month navigation in the calendar', async () => {
    const { user } = renderPlan(planStorage(['tomato'], { view: 'month' }))
    await user.click(day('2027-03-24'))
    await user.click(within(dayDetails()).getByRole('checkbox', { name: START }))
    expect(bar()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(bar()).toBeNull()
  })

  it('has no axe violations while shown', async () => {
    const { user } = renderPlan()
    await user.click(doneBox(START))
    await waitFor(() => expect(doneStatus()).toHaveTextContent('marked done.'))
    expect(await axeViolations()).toEqual([])
  })
})

describe('calendar tab stop', () => {
  function tabbableDay(): HTMLElement[] {
    return screen.getAllByRole('button').filter((b) => b.hasAttribute('data-date') && b.tabIndex === 0)
  }

  it('starts on the first day with a task still shown', async () => {
    renderPlan(planStorage(['tomato'], { view: 'month' }))
    expect(tabbableDay()).toEqual([day('2027-03-24')])
  })

  it('skips days whose only tasks are done and hidden, keeping the month', async () => {
    renderPlan(planStorage(['tomato'], { view: 'month', done: ['tomato-startIndoors-2027'] }))
    expect(caption()).toBe('March 2027')
    expect(tabbableDay()).toEqual([day('2027-03-01')])
  })
})
