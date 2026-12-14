// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { Calendar } from './components/Calendar'
import { formatWeekdayDate } from './lib/calendar'
import { PLANTS } from './lib/plants'
import { STORAGE_KEY } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  resetHash,
  scheduleEvents,
  setDate,
  storageWithoutFertilizing,
} from './test-utils'

// Outside the tomato schedule, so the calendar opens on the first event month.
const TODAY = '2026-12-04'

afterEach(() => {
  cleanup()
  resetHash()
})

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
})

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

/** Renders the app with tomato, a 2027-05-19 last frost and the calendar view. */
async function renderTomatoCalendar(today = TODAY) {
  const user = userEvent.setup()
  render(<App storage={storageWithoutFertilizing()} today={today} />)
  setDate(/last spring frost/i, '2027-05-19')
  await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
  await goToPage(user, 'My plan')
  await user.click(screen.getByRole('button', { name: 'Month' }))
  return user
}

describe('view switch', () => {
  it('defaults to the list and switches to the calendar and back', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    setDate(/last spring frost/i, '2027-05-19')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')

    const list = screen.getByRole('button', { name: 'List' })
    const calendar = screen.getByRole('button', { name: 'Month' })
    expect(list).toHaveAttribute('aria-pressed', 'true')
    expect(calendar).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
    expect(grid()).not.toBeInTheDocument()

    await user.click(calendar)
    expect(calendar).toHaveAttribute('aria-pressed', 'true')
    expect(list).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('table', { name: 'March 2027' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'March 2027' })).not.toBeInTheDocument()

    await user.click(list)
    expect(grid()).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
  })

  it('remembers the chosen view after a reload with the same storage', async () => {
    const user = userEvent.setup()
    const storage = storageWithoutFertilizing()
    const first = render(<App storage={storage} today={TODAY} />)
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}')).toMatchObject({ view: 'month' })
    first.unmount()

    render(<App storage={storage} today={TODAY} />)
    // The hash is still #plan, so the reload opens My plan.
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the same empty state and live summary in the calendar view', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter your last spring frost date and pick at least one plant',
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await goToPage(user, 'Setup')
    setDate(/last spring frost/i, '2027-05-19')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('3 planting dates for 1 plant.')
  })
})

describe('month grid', () => {
  it('shows tomato chips on Mar 24 through 31 and not on Mar 23', async () => {
    await renderTomatoCalendar()
    expect(caption()).toBe('March 2027')
    expect(day('2027-03-23')).not.toHaveTextContent('Tomato')
    for (let d = 24; d <= 31; d++) {
      expect(day(`2027-03-${d}`)).toHaveTextContent('Tomato Start')
    }
  })

  it('has Sunday-first weekday headers with full names and empty cells outside the month', async () => {
    await renderTomatoCalendar()
    const headers = screen.getAllByRole('columnheader')
    expect(headers.map((h) => h.textContent)).toEqual([
      'SunSunday',
      'MonMonday',
      'TueTuesday',
      'WedWednesday',
      'ThuThursday',
      'FriFriday',
      'SatSaturday',
    ])
    headers.forEach((h) => expect(h).toHaveAttribute('scope', 'col'))
    // March 2027 starts on a Monday, so the first cell is empty.
    const firstRow = screen.getAllByRole('row')[1]
    const cells = within(firstRow).getAllByRole('cell')
    expect(cells[0]).toBeEmptyDOMElement()
    expect(within(cells[1]).getByRole('button')).toHaveAccessibleName(/^Mon, Mar 1, 2027/)
  })

  it('shows at most 3 chips per day, then "+N more", and a task count', async () => {
    // Precondition: "Select all" must give some day more than 3 tasks.
    expect(PLANTS.length).toBeGreaterThan(3)
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    setDate(/last spring frost/i, '2027-05-19')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(screen.getByRole('button', { name: /^Next month/ }))

    // Find a busy day in April and check its chips against its details.
    const busy = screen
      .getAllByRole('button')
      .filter((b) => b.hasAttribute('data-date'))
      .find((b) => b.querySelectorAll('.chip').length === 3 && b.textContent?.includes('more'))
    if (!busy) throw new Error('expected a day with more than 3 tasks in April 2027')
    await user.click(busy)
    const total = within(screen.getByRole('table', { name: /^Tasks for/ }))
      .getAllByRole('rowheader').length
    expect(busy).toHaveTextContent(`+${total - 3} more`)
    expect(busy).toHaveAccessibleName(new RegExp(`${total} tasks`))
  })

  it('marks today with visible text and aria-current', async () => {
    await renderTomatoCalendar('2027-03-26')
    expect(caption()).toBe('March 2027')
    const today = day('2027-03-26')
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(today).toHaveTextContent('Today')
    expect(day('2027-03-25')).not.toHaveAttribute('aria-current')
    expect(screen.getAllByText('Today')).toHaveLength(1)
  })

  it('opens on the current month when it is inside the schedule', async () => {
    await renderTomatoCalendar('2027-05-10')
    expect(caption()).toBe('May 2027')
  })

  it('moves between months with the previous and next buttons', async () => {
    const user = await renderTomatoCalendar()
    const next = screen.getByRole('button', { name: 'Next month (April 2027)' })
    await user.click(next)
    expect(caption()).toBe('April 2027')
    // Focus stays on the button, whose name now points one month further.
    expect(next).toHaveFocus()
    expect(next).toHaveAccessibleName('Next month (May 2027)')

    await user.click(screen.getByRole('button', { name: 'Previous month (March 2027)' }))
    await user.click(screen.getByRole('button', { name: 'Previous month (February 2027)' }))
    expect(caption()).toBe('February 2027')
  })

  it('announces the month shown after the previous and next buttons', async () => {
    const user = await renderTomatoCalendar()
    const announcement = document.querySelector('.calendar > p[aria-live="polite"]')
    expect(announcement).toBeInTheDocument()
    expect(announcement).toBeEmptyDOMElement()

    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(announcement).toHaveTextContent('Showing April 2027')
    await user.click(screen.getByRole('button', { name: /^Previous month/ }))
    expect(announcement).toHaveTextContent('Showing March 2027')

    // Arrow keys move focus to a day that names its month, so they clear the text instead
    // of announcing. Then Next back to March changes the text again, so it is announced.
    day('2027-03-01').focus()
    await user.keyboard('{ArrowLeft}')
    expect(caption()).toBe('February 2027')
    expect(announcement).toBeEmptyDOMElement()
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(caption()).toBe('March 2027')
    expect(announcement).toHaveTextContent('Showing March 2027')
  })

  it('shows a fresh calendar after a round trip to Setup changes the frost date', async () => {
    const user = await renderTomatoCalendar()
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(caption()).toBe('April 2027')

    // The frost date is on Setup, so the calendar remounts on return and starts fresh.
    await goToPage(user, 'Setup')
    setDate(/last spring frost/i, '2028-05-19')
    await goToPage(user, 'My plan')
    expect(caption()).toBe('March 2028')
    expect(document.querySelector('.calendar > p[aria-live="polite"]')).toBeEmptyDOMElement()
  })

  it('crosses a year end with the month buttons', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    setDate(/last spring frost/i, '2027-05-19')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    for (const target of ['February 2027', 'January 2027', 'December 2026']) {
      await user.click(screen.getByRole('button', { name: `Previous month (${target})` }))
    }
    expect(caption()).toBe('December 2026')
  })
})

describe('keyboard', () => {
  it('has one day in the tab order and moves by day and week with arrow keys', async () => {
    const user = await renderTomatoCalendar()
    const tabbable = () =>
      screen.getAllByRole('button').filter((b) => b.hasAttribute('data-date') && b.tabIndex === 0)
    // The first day with tasks takes the tab stop when today isn't in the month.
    expect(tabbable()).toEqual([day('2027-03-24')])

    day('2027-03-24').focus()
    await user.keyboard('{ArrowRight}')
    expect(day('2027-03-25')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(day('2027-04-01')).toHaveFocus()
    expect(caption()).toBe('April 2027')
    expect(tabbable()).toEqual([day('2027-04-01')])

    await user.keyboard('{ArrowLeft}')
    expect(caption()).toBe('March 2027')
    expect(day('2027-03-31')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(day('2027-03-24')).toHaveFocus()
  })

  it('crosses into the previous month with ArrowUp', async () => {
    const user = await renderTomatoCalendar()
    day('2027-03-24').focus()
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(caption()).toBe('February 2027')
    expect(day('2027-02-24')).toHaveFocus()
  })

  it('tabs into the grid after the month changes', async () => {
    const user = await renderTomatoCalendar()
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    await user.tab()
    expect(day('2027-04-01')).toHaveFocus()
  })
})

describe('day details', () => {
  it('shows the chosen day with full plant names, steps and date ranges, keeping focus', async () => {
    const user = await renderTomatoCalendar()
    const details = screen.getByText(/choose a day/i).closest('.day-details') as HTMLElement
    // The details hold checkboxes, so they aren't a live region; a separate line announces.
    expect(details).not.toHaveAttribute('aria-live')
    const announcement = screen.getByTestId('day-announcement')
    expect(announcement).toHaveAttribute('aria-live', 'polite')
    expect(announcement).toBeEmptyDOMElement()

    day('2027-03-24').focus()
    await user.keyboard('{Enter}')
    expect(day('2027-03-24')).toHaveFocus()
    expect(announcement).toHaveTextContent('Tasks for Wed, Mar 24, 2027: 1 to do.')
    const heading = screen.getByRole('heading', { name: 'Tasks for Wed, Mar 24, 2027' })
    expect(details).toContainElement(heading)
    const table = within(details).getByRole('table', { name: 'Tasks for Wed, Mar 24, 2027' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
    const cells = [...rows[0].querySelectorAll('th, td')]
    expect(cells.map((c) => c.textContent)).toEqual(['Tomato: Start seeds indoors', 'Mar 24 – Apr 7', ''])
  })

  it('says when a chosen day has no tasks', async () => {
    const user = await renderTomatoCalendar()
    await user.click(day('2027-03-10'))
    expect(screen.getByRole('heading', { name: 'Tasks for Wed, Mar 10, 2027' })).toBeInTheDocument()
    expect(screen.getByText('No tasks on this day.')).toBeInTheDocument()
  })
})

describe('calendar accessibility', () => {
  it('has no axe violations in the empty calendar view', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with a filled calendar and day details', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today="2027-04-02" />)
    setDate(/last spring frost/i, '2027-05-19')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(await axeViolations()).toEqual([])

    await user.click(day('2027-04-02'))
    expect(screen.getByRole('heading', { name: /^Tasks for/ })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })
})

// Rendered on its own: through the app, events only change on Setup, which unmounts the
// calendar. These cover changes while it stays mounted (e.g. new frost dates while it is open).
/** No tasks done; the handler isn't used by these tests. */
const DONE_PROPS = { done: new Set<string>(), showCompleted: false, onDoneChange: () => {} }

describe('calendar when its events change while mounted', () => {
  it('resets the month and clears the announcement when the shown month leaves the range', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <Calendar events={scheduleEvents(['tomato'], '2027-05-19')} today={TODAY} {...DONE_PROPS} />,
    )
    const announcement = document.querySelector('.calendar > p[aria-live="polite"]')
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(caption()).toBe('April 2027')
    expect(announcement).toHaveTextContent('Showing April 2027')

    // A frost date a year later moves the whole schedule, so April 2027 is out of range.
    rerender(<Calendar events={scheduleEvents(['tomato'], '2028-05-19')} today={TODAY} {...DONE_PROPS} />)
    expect(caption()).toBe('March 2028')
    expect(announcement).toBeEmptyDOMElement()
    expect(screen.getAllByRole('button').filter((b) => b.tabIndex === 0 && b.hasAttribute('data-date'))).toEqual([
      day('2028-03-24'),
    ])
  })

  it('keeps the shown month when it is still inside the new range', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <Calendar events={scheduleEvents(['tomato'], '2027-05-19')} today={TODAY} {...DONE_PROPS} />,
    )
    await user.click(screen.getByRole('button', { name: /^Next month/ }))
    expect(caption()).toBe('April 2027')

    rerender(<Calendar events={scheduleEvents(['tomato', 'pepper'], '2027-05-19')} today={TODAY} {...DONE_PROPS} />)
    expect(caption()).toBe('April 2027')
  })
})
