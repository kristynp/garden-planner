// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import indexHtml from '../index.html?raw'
import App from './App'
import { STORAGE_KEY, type StorageLike } from './lib/storage'

class MemoryStorage implements StorageLike {
  private data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
}

afterEach(cleanup)

function setDate(label: RegExp, value: string) {
  // Date inputs in jsdom don't accept typed keystrokes, so set the value directly.
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

/** Runs axe on the whole document and returns readable violation summaries. */
async function axeViolations(): Promise<string[]> {
  const results = await axe.run(document.documentElement, {
    // jsdom has no layout or rendering, so axe can't compute contrast there.
    // Contrast is checked by hand; see the ratios in index.css.
    rules: { 'color-contrast': { enabled: false } },
  })
  return results.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
  )
}

function agendaRow(plant: string, step: string): HTMLElement {
  const schedule = screen.getByRole('region', { name: 'Planting schedule' })
  const row = within(schedule)
    .getAllByRole('listitem')
    .find((li) => li.textContent?.includes(plant) && li.textContent.includes(step))
  if (!row) throw new Error(`no agenda row for ${plant} / ${step}`)
  return row
}

describe('App', () => {
  it('shows an empty state saying both the frost date and plants are missing', () => {
    render(<App storage={new MemoryStorage()} />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter your last spring frost date and pick at least one plant',
    )
  })

  it('asks for plants once a last frost date is set', () => {
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    expect(screen.getByRole('status')).toHaveTextContent('Pick at least one plant')
  })

  it('asks for a last frost date once a plant is picked', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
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
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
    expect(agendaRow('Tomato', 'Start seeds indoors')).toHaveTextContent('Mar 24 – Apr 7')
    expect(screen.getByRole('status')).toHaveTextContent('3 planting dates for 1 plant.')
  })

  it('shows the fall buffer and schedule warnings', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Garlic' }))
    expect(screen.getByRole('status')).toHaveTextContent(
      'Garlic: fall planting skipped because no first fall frost date is set.',
    )

    setDate(/first fall frost/i, '2027-10-07')
    expect(
      screen.getByText('Planning as if first fall frost is Sep 23 (Oct 7 − 14-day safety buffer)'),
    ).toBeInTheDocument()
    expect(agendaRow('Garlic', 'Plant in fall')).toHaveTextContent('Sep 23 – Oct 14')
  })

  it('uses the edited buffer and shows an inline error for an invalid one', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    const buffer = screen.getByLabelText(/safety buffer/i)

    // The explanation is always tied to the field, even without an error.
    expect(buffer).toHaveAttribute('aria-describedby', 'safety-buffer-help')
    expect(buffer).not.toHaveAttribute('aria-invalid')
    expect(buffer).toHaveAccessibleDescription(/adds margin toward the cold side/)

    await user.clear(buffer)
    await user.type(buffer, '0')
    expect(agendaRow('Tomato', 'Start seeds indoors')).toHaveTextContent('Mar 10 – Mar 24')

    await user.clear(buffer)
    expect(buffer).toHaveAttribute('aria-invalid', 'true')
    expect(buffer).toHaveAttribute('aria-describedby', 'safety-buffer-help safety-buffer-error')
    expect(buffer).toHaveAccessibleDescription(/adds margin toward the cold side.*whole number of days/)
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

    render(<App storage={storage} />)
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-05')
    expect(screen.getByLabelText(/first fall frost/i)).toHaveValue('2027-10-07')
    expect(screen.getByLabelText(/safety buffer/i)).toHaveValue(7)
    expect(screen.getByRole('checkbox', { name: 'Tomato' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Pepper' })).not.toBeChecked()
    // Buffered last frost is May 12, so 8 to 6 weeks before is Mar 17 to Mar 31.
    expect(agendaRow('Tomato', 'Start seeds indoors')).toHaveTextContent('Mar 17 – Mar 31')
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

describe('accessibility', () => {
  // The test document is jsdom's blank page; copy lang and title from the real index.html
  // so axe checks what the browser actually gets.
  beforeEach(() => {
    const page = new DOMParser().parseFromString(indexHtml, 'text/html')
    document.documentElement.lang = page.documentElement.lang
    document.title = page.title
  })

  it('index.html sets a language and a meaningful title', () => {
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toMatch(/garden planner/i)
  })

  it('has one h1, a main landmark and a labelled plant fieldset', () => {
    render(<App storage={new MemoryStorage()} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /choose what you're growing/i })).toBeInTheDocument()
  })

  it('does not turn each month into a landmark', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'))).toEqual([
      'settings-heading',
      'plants-heading',
      'agenda-heading',
    ])
  })

  it('has no axe violations in the empty state', async () => {
    render(<App storage={new MemoryStorage()} />)
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with a filled-in schedule, warnings and a buffer error', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} />)
    setDate(/last spring frost/i, '2027-05-05')
    await user.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getByRole('status')).toHaveTextContent('Warning:')
    expect(await axeViolations()).toEqual([])

    await user.clear(screen.getByLabelText(/safety buffer/i))
    expect(await axeViolations()).toEqual([])
  })
})
