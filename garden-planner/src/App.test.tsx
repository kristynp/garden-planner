// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { defaultState, saveState, STORAGE_KEY } from './lib/storage'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  MemoryStorage,
  resetHash,
  setDate,
} from './test-utils'

beforeEach(resetHash)
afterEach(() => {
  cleanup()
  resetHash()
})

function agendaRow(plant: string, step: string): HTMLElement {
  const schedule = screen.getByRole('region', { name: 'Planting schedule' })
  const row = within(schedule)
    .getAllByRole('row')
    .find((tr) => tr.textContent?.includes(plant) && tr.textContent.includes(step))
  if (!row) throw new Error(`no agenda row for ${plant} / ${step}`)
  return row
}

/** Storage for a user who already has a last frost date and tomatoes picked. */
function readyStorage(): MemoryStorage {
  const storage = new MemoryStorage()
  const state = defaultState()
  saveState(
    { ...state, settings: { ...state.settings, lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'] },
    storage,
  )
  return storage
}

function pageLink(name: 'Setup' | 'My plan'): HTMLElement {
  const nav = screen.getByRole('navigation', { name: 'Pages' })
  return within(nav).getByRole('link', { name })
}

function pageHeading(): HTMLElement {
  return screen.getByRole('heading', { level: 2 })
}

describe('App', () => {
  it('shows an empty state saying both the frost date and plants are missing', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter your last spring frost date and pick at least one plant',
    )
  })

  it('asks for plants once a last frost date is set', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent('Pick at least one plant')
  })

  it('asks for a last frost date once a plant is picked', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter your last spring frost date to see your planting schedule.',
    )
  })

  it('shows tomato start-indoors dates from the buffered last frost', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    expect(
      screen.getByText('Planning as if last frost is May 19 (May 5 + 14-day safety buffer)'),
    ).toBeInTheDocument()

    await goToPage(user, 'My plan')
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
    expect(agendaRow('Tomato', 'Start seeds indoors')).toHaveTextContent('Mar 24 – Apr 7')
    expect(screen.getByRole('status')).toHaveTextContent('3 planting dates for 1 plant.')
  })

  it('shows the fall buffer and schedule warnings', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Garlic' }))
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Garlic: fall planting skipped because no first fall frost date is set.',
    )

    await goToPage(user, 'Setup')
    setDate(/first fall frost/i, '2027-10-07')
    expect(
      screen.getByText('Planning as if first fall frost is Sep 23 (Oct 7 − 14-day safety buffer)'),
    ).toBeInTheDocument()
    await goToPage(user, 'My plan')
    expect(agendaRow('Garlic', 'Plant in fall')).toHaveTextContent('Sep 23 – Oct 14')
  })

  it('uses the edited buffer and shows an inline error for an invalid one', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    let buffer = screen.getByLabelText(/safety buffer/i)

    // The explanation is always tied to the field, even without an error.
    expect(buffer).toHaveAttribute('aria-describedby', 'safety-buffer-help')
    expect(buffer).not.toHaveAttribute('aria-invalid')
    expect(buffer).toHaveAccessibleDescription(/adds margin toward the cold side/)

    await user.clear(buffer)
    await user.type(buffer, '0')
    await goToPage(user, 'My plan')
    expect(agendaRow('Tomato', 'Start seeds indoors')).toHaveTextContent('Mar 10 – Mar 24')

    await goToPage(user, 'Setup')
    buffer = screen.getByLabelText(/safety buffer/i)
    await user.clear(buffer)
    expect(buffer).toHaveAttribute('aria-invalid', 'true')
    expect(buffer).toHaveAttribute('aria-describedby', 'safety-buffer-help safety-buffer-error')
    expect(buffer).toHaveAccessibleDescription(/adds margin toward the cold side.*whole number of days/)

    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent('Fix the safety buffer')
    expect(screen.queryByRole('heading', { name: 'March 2027' })).not.toBeInTheDocument()
  })

  it('selects all and clears plants', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes.every((b) => (b as HTMLInputElement).checked)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(boxes.some((b) => (b as HTMLInputElement).checked)).toBe(false)
  })

  it('restores inputs and the schedule after a reload', async () => {
    const user = userEvent.setup()
    const storage = new MemoryStorage()
    const first = render(<App storage={storage} />)
    setDate(/last spring frost/i, '2027-05-05')
    setDate(/first fall frost/i, '2027-10-07')
    const buffer = screen.getByLabelText(/safety buffer/i)
    await user.clear(buffer)
    await user.type(buffer, '7')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    first.unmount()

    // With no hash, a returning user with a plan lands on My plan.
    render(<App storage={storage} />)
    expect(pageHeading()).toHaveTextContent('My plan')
    // Buffered last frost is May 12, so 8 to 6 weeks before is Mar 17 to Mar 31.
    expect(agendaRow('Tomato', 'Start seeds indoors')).toHaveTextContent('Mar 17 – Mar 31')

    await goToPage(user, 'Setup')
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-05')
    expect(screen.getByLabelText(/first fall frost/i)).toHaveValue('2027-10-07')
    expect(screen.getByLabelText(/safety buffer/i)).toHaveValue(7)
    expect(screen.getByRole('checkbox', { name: 'Tomato' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Pepper' })).not.toBeChecked()
  })

  it('falls back to defaults when stored data is corrupt', () => {
    const storage = new MemoryStorage()
    storage.setItem(STORAGE_KEY, '{oops')
    render(<App storage={storage} />)
    expect(screen.getByLabelText(/safety buffer/i)).toHaveValue(14)
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('')
  })

  it('links to the Farmer’s Almanac lookup in a new tab', () => {
    render(<App storage={new MemoryStorage()} />)
    const link = screen.getByRole('link', { name: /frost date lookup/i })
    expect(link).toHaveAttribute('href', 'https://www.almanac.com/gardening/frostdates')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link).toHaveAccessibleName(/opens in a new tab/)
  })
})

describe('pages', () => {
  it('opens on Setup for a new user, with only the setup content', () => {
    render(<App storage={new MemoryStorage()} />)
    expect(pageHeading()).toHaveTextContent('Setup')
    expect(screen.getByRole('heading', { name: 'Frost dates' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Plants' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Planting schedule' })).not.toBeInTheDocument()
    expect(window.location.hash).toBe('')
  })

  it('opens on My plan for a user with a frost date and a plant, with only the plan', () => {
    render(<App storage={readyStorage()} />)
    expect(pageHeading()).toHaveTextContent('My plan')
    expect(screen.getByRole('heading', { name: 'Planting schedule' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Frost dates' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /choose what you're growing/i })).not.toBeInTheDocument()
    // The default doesn't rewrite the URL.
    expect(window.location.hash).toBe('')
  })

  it('opens the page named in the hash, whatever the default', () => {
    window.history.replaceState(null, '', '#setup')
    render(<App storage={readyStorage()} />)
    expect(pageHeading()).toHaveTextContent('Setup')
    cleanup()

    window.history.replaceState(null, '', '#plan')
    render(<App storage={new MemoryStorage()} />)
    expect(pageHeading()).toHaveTextContent('My plan')
  })

  it('falls back to the default page for an unknown hash', () => {
    window.history.replaceState(null, '', '#nope')
    render(<App storage={readyStorage()} />)
    expect(pageHeading()).toHaveTextContent('My plan')
  })

  it('stays on Setup while the user finishes setting up', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    expect(pageHeading()).toHaveTextContent('Setup')
  })

  it('switches pages with the nav links and marks the current one', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    expect(pageLink('Setup')).toHaveAttribute('href', '#setup')
    expect(pageLink('My plan')).toHaveAttribute('href', '#plan')
    expect(pageLink('Setup')).toHaveAttribute('aria-current', 'page')
    expect(pageLink('My plan')).not.toHaveAttribute('aria-current')

    await goToPage(user, 'My plan')
    expect(window.location.hash).toBe('#plan')
    expect(pageLink('My plan')).toHaveAttribute('aria-current', 'page')
    expect(pageLink('Setup')).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('heading', { name: 'Planting schedule' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Frost dates' })).not.toBeInTheDocument()

    await goToPage(user, 'Setup')
    expect(pageLink('Setup')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { name: 'Frost dates' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Planting schedule' })).not.toBeInTheDocument()
  })

  it('follows the browser hash, as back and forward do', async () => {
    render(<App storage={new MemoryStorage()} />)
    act(() => {
      window.location.hash = '#plan'
    })
    expect(await screen.findByRole('heading', { level: 2, name: 'My plan' })).toBeInTheDocument()
  })

  it('returns to the page shown at load when Back leads to the hash-less URL', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    await goToPage(user, 'My plan')
    // The user is now "ready", but the hash-less entry still means the page it showed: Setup.
    act(() => {
      window.location.hash = ''
    })
    expect(await screen.findByRole('heading', { level: 2, name: 'Setup' })).toHaveFocus()
  })

  it('moves focus to the page heading on a switch, but not on first load', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    expect(pageHeading()).not.toHaveFocus()
    expect(document.body).toHaveFocus()

    await goToPage(user, 'My plan')
    expect(pageHeading()).toHaveFocus()
    expect(pageHeading()).toHaveAttribute('tabindex', '-1')

    await goToPage(user, 'Setup')
    expect(pageHeading()).toHaveFocus()
  })

  it('sets the document title for each page', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    expect(document.title).toBe('Setup – Garden planner')
    await goToPage(user, 'My plan')
    expect(document.title).toBe('My plan – Garden planner')
    await goToPage(user, 'Setup')
    expect(document.title).toBe('Setup – Garden planner')
  })

  it('keeps invalid buffer text and its error across a trip to My plan and back', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    const buffer = screen.getByLabelText(/safety buffer/i)
    await user.clear(buffer)
    await user.type(buffer, '1.5')
    expect(screen.getByText(/whole number of days/)).toBeInTheDocument()

    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent('Fix the safety buffer')
    await goToPage(user, 'Setup')
    const restored = screen.getByLabelText(/safety buffer/i)
    // A number input reports "" for some partial text, so check the error state, not just the value.
    expect(restored).toHaveAttribute('aria-invalid', 'true')
    expect(restored).toHaveAccessibleDescription(/whole number of days/)
  })

  it('ends Setup with a link to the plan', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    const main = screen.getByRole('main')
    const seePlan = within(main).getByRole('link', { name: 'See my plan' })
    // After the plant picker, so it's where the user ends up once they've chosen.
    const plants = screen.getByRole('group', { name: /choose what you're growing/i })
    expect(plants.compareDocumentPosition(seePlan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(seePlan).toHaveAttribute('href', '#plan')

    await user.click(seePlan)
    expect(await screen.findByRole('heading', { level: 2, name: 'My plan' })).toHaveFocus()
  })

  it('links back to Setup while the plan is incomplete or the buffer is invalid', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await goToPage(user, 'My plan')
    const goToSetup = within(screen.getByRole('main')).getByRole('link', { name: 'Go to Setup' })
    expect(goToSetup).toHaveAttribute('href', '#setup')

    await user.click(goToSetup)
    expect(await screen.findByRole('heading', { level: 2, name: 'Setup' })).toHaveFocus()
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    await goToPage(user, 'My plan')
    expect(screen.queryByRole('link', { name: 'Go to Setup' })).not.toBeInTheDocument()

    await goToPage(user, 'Setup')
    await user.clear(screen.getByLabelText(/safety buffer/i))
    await goToPage(user, 'My plan')
    expect(screen.getByRole('link', { name: 'Go to Setup' })).toBeInTheDocument()
  })
})

describe('accessibility', () => {
  beforeEach(copyIndexHtmlLangAndTitle)

  it('index.html sets a language and a meaningful title', () => {
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toMatch(/garden planner/i)
  })

  it('has one h1, a main landmark, a labelled nav and a labelled plant fieldset', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    // The seedling emoji is decorative (aria-hidden), so it isn't part of the name.
    expect(screen.getByRole('heading', { level: 1, name: 'Garden planner' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /choose what you're growing/i })).toBeInTheDocument()
    await goToPage(user, 'My plan')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('keeps headings in order with no skipped levels on both pages', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    const levels = () =>
      screen.getAllByRole('heading').map((h) => Number(h.tagName.slice(1)))
    const assertInOrder = (ls: number[]) => {
      expect(ls[0]).toBe(1)
      ls.slice(1).forEach((level, i) => expect(level).toBeLessThanOrEqual(ls[i] + 1))
    }
    expect(levels()).toEqual([1, 2, 3, 3])
    await goToPage(user, 'My plan')
    assertInOrder(levels())
    expect(levels().slice(0, 4)).toEqual([1, 2, 3, 4])

    // Calendar view with a day chosen adds the h4 "Tasks for …" heading.
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(screen.getByRole('button', { name: /^Wed, Mar 24, 2027/ }))
    expect(screen.getByRole('heading', { name: /^Tasks for/ }).tagName).toBe('H4')
    assertInOrder(levels())
    expect(levels()).toEqual([1, 2, 3, 4])
  })

  it('does not turn each month into a landmark', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'))).toEqual([
      'settings-heading',
      'plants-heading',
    ])
    await goToPage(user, 'My plan')
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'))).toEqual([
      'agenda-heading',
    ])
  })

  it('has no axe violations on either page in the empty state', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    expect(await axeViolations()).toEqual([])
    await goToPage(user, 'My plan')
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with a filled-in schedule, warnings and a buffer error', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(await axeViolations()).toEqual([])
    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent('Warning:')
    expect(await axeViolations()).toEqual([])

    await goToPage(user, 'Setup')
    await user.clear(screen.getByLabelText(/safety buffer/i))
    expect(await axeViolations()).toEqual([])
    await goToPage(user, 'My plan')
    expect(await axeViolations()).toEqual([])
  })
})
