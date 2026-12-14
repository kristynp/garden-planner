// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CalendarDownload } from './components/CalendarDownload'
import {
  axeViolations,
  copyIndexHtmlLangAndTitle,
  goToPage,
  resetHash,
  scheduleEvents,
  setDate,
  storageWithoutFertilizing,
} from './test-utils'

const TODAY = '2026-12-04'
const BUTTON = 'Download calendar file (.ics)'
const BLOB_URL = 'blob:garden-planner-test'

let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>
let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>
let clickedLinks: HTMLAnchorElement[]
const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL }

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
  // jsdom implements neither, so stub them for each test.
  createObjectURL = vi.fn<(blob: Blob) => string>(() => BLOB_URL)
  revokeObjectURL = vi.fn<(url: string) => void>()
  URL.createObjectURL = createObjectURL
  URL.revokeObjectURL = revokeObjectURL
  clickedLinks = []
  // Record the link instead of letting jsdom try (and fail) to navigate.
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clickedLinks.push(this)
  })
})

afterEach(() => {
  cleanup()
  resetHash()
  vi.restoreAllMocks()
  Object.assign(URL, original)
})

async function renderTomato() {
  const user = userEvent.setup()
  render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
  setDate(/last spring frost/i, '2027-05-19')
  await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
  await goToPage(user, 'My plan')
  return user
}

describe('calendar file download', () => {
  it('appears only when there are events', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    await goToPage(user, 'My plan')
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()

    await goToPage(user, 'Setup')
    setDate(/last spring frost/i, '2027-05-19')
    await goToPage(user, 'My plan')
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')
    expect(screen.getByRole('button', { name: BUTTON })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument()

    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()
  })

  it('describes the button with a visible hint and offers import help', async () => {
    await renderTomato()
    expect(screen.getByRole('button', { name: BUTTON })).toHaveAccessibleDescription(
      /reminder at 9:30 on the day each task’s window opens/,
    )
    const help = screen.getByText('How to import the calendar file').closest('details')
    expect(help).toHaveTextContent('File > Import')
    expect(help).toHaveTextContent('Settings > Import & export > Import')
    expect(help).toHaveTextContent('separate calendar')
    expect(help).toHaveTextContent(/Apple Calendar updates the events and reminders/)
    expect(help).toHaveTextContent(
      'it never removes events. If you see duplicates, or tasks for plants you removed, delete the Garden calendar and import the new file.',
    )
    expect(help).toHaveTextContent(/Google Calendar may ignore the file’s 9:30 reminders/)
    expect(help).toHaveTextContent(/may not update events when you re-import/)
  })

  it('downloads an .ics Blob with the tomato event and revokes the URL', async () => {
    const user = await renderTomato()
    await user.click(screen.getByRole('button', { name: BUTTON }))

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = createObjectURL.mock.calls[0][0]
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe('text/calendar;charset=utf-8')
    const text = await blob.text()
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    const lines = text.replace(/\r\n /g, '').split('\r\n')
    const begin = lines.indexOf('BEGIN:VEVENT')
    const block = lines.slice(begin, lines.indexOf('END:VEVENT', begin) + 1)
    // DTSTAMP is the click time, so only its format is fixed.
    expect(block[2]).toMatch(/^DTSTAMP:\d{8}T\d{6}Z$/)
    expect(block.toSpliced(2, 1)).toEqual([
      'BEGIN:VEVENT',
      'UID:tomato-startIndoors-2027@garden-planner',
      'DTSTART;VALUE=DATE:20270324',
      'DTEND;VALUE=DATE:20270325',
      'SUMMARY:Tomato: Start seeds indoors',
      'DESCRIPTION:Window: Mar 24 – Apr 7\\, 2027',
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Tomato: Start seeds indoors',
      'TRIGGER:PT9H30M',
      'END:VALARM',
      'END:VEVENT',
    ])

    expect(clickedLinks).toHaveLength(1)
    expect(clickedLinks[0].getAttribute('href')).toBe(BLOB_URL)
    expect(clickedLinks[0].download).toBe('garden-planner-2027.ics')
    expect(clickedLinks[0]).not.toBeInTheDocument()
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith(BLOB_URL))
  })

  it('names the file after the year of the earliest event', async () => {
    const user = userEvent.setup()
    render(<App storage={storageWithoutFertilizing()} today={TODAY} />)
    // Last frost Feb 1, 2027: tomatoes start indoors in early December 2026.
    setDate(/last spring frost/i, '2027-02-01')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await goToPage(user, 'My plan')
    await user.click(screen.getByRole('button', { name: BUTTON }))
    expect(clickedLinks[0].download).toBe('garden-planner-2026.ics')
  })

  it('announces the download politely without moving focus', async () => {
    const user = await renderTomato()
    const button = screen.getByRole('button', { name: BUTTON })
    const region = screen.getByTestId('download-status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toBeEmptyDOMElement()

    await user.click(button)
    await waitFor(() => expect(region).toHaveTextContent('Calendar file downloaded'))
    expect(button).toHaveFocus()
  })

  it('announces a second download by clearing the message and setting it again', async () => {
    const user = await renderTomato()
    const button = screen.getByRole('button', { name: BUTTON })
    const region = screen.getByTestId('download-status')
    await user.click(button)
    await waitFor(() => expect(region).toHaveTextContent('Calendar file downloaded'))

    await user.click(button)
    expect(region).toBeEmptyDOMElement()
    await waitFor(() => expect(region).toHaveTextContent('Calendar file downloaded'))
    expect(createObjectURL).toHaveBeenCalledTimes(2)
  })

  it('shows an empty message after a round trip to Setup changes the plants', async () => {
    const user = await renderTomato()
    const region = screen.getByTestId('download-status')
    await user.click(screen.getByRole('button', { name: BUTTON }))
    await waitFor(() => expect(region).toHaveTextContent('Calendar file downloaded'))

    // Plants are picked on Setup, so the download remounts on return and starts empty.
    await goToPage(user, 'Setup')
    await user.click(screen.getByRole('checkbox', { name: 'Spring Pepper' }))
    await goToPage(user, 'My plan')
    expect(screen.getByTestId('download-status')).toBeEmptyDOMElement()
  })

  it('leaves done tasks out of the file', async () => {
    const user = await renderTomato()
    await user.click(screen.getByRole('checkbox', { name: 'Done Tomato: Start seeds indoors' }))
    await user.click(screen.getByRole('button', { name: BUTTON }))
    const text = await createObjectURL.mock.calls[0][0].text()
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(text).not.toContain('UID:tomato-startIndoors-2027@garden-planner')
    expect(text).toContain('UID:tomato-hardenOff-2027@garden-planner')
    expect(text).toContain('UID:tomato-transplant-2027@garden-planner')
  })

  it('hides the download and says why when every task is done', async () => {
    const user = await renderTomato()
    for (const step of ['Start seeds indoors', 'Begin hardening off', 'Transplant outdoors']) {
      await user.click(screen.getByRole('checkbox', { name: `Done Tomato: ${step}` }))
    }
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()
    expect(
      screen.getByText('Every task is done, so there is no calendar file to download.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument()
  })

  it('has no axe violations with the button in the list view', async () => {
    const user = await renderTomato()
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByText('How to import the calendar file'))
    await user.click(screen.getByRole('button', { name: BUTTON }))
    await waitFor(() =>
      expect(screen.getByTestId('download-status')).toHaveTextContent('Calendar file downloaded'),
    )
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations with the button in the calendar view', async () => {
    const user = await renderTomato()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })
})

// Rendered on its own, so the events can be swapped directly. Through the app they change
// while it stays mounted when tasks are checked off as done.
describe('calendar file download when its events change while mounted', () => {
  const tomato = scheduleEvents(['tomato'], '2027-05-19')

  it('clears the message when the schedule changes', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<CalendarDownload events={tomato} />)
    const region = screen.getByTestId('download-status')
    await user.click(screen.getByRole('button', { name: BUTTON }))
    await waitFor(() => expect(region).toHaveTextContent('Calendar file downloaded'))

    rerender(<CalendarDownload events={scheduleEvents(['tomato', 'pepper'], '2027-05-19')} />)
    expect(region).toBeEmptyDOMElement()
  })

  it('cancels a pending message when the schedule changes before it appears', () => {
    vi.useFakeTimers()
    try {
      const { rerender } = render(<CalendarDownload events={tomato} />)
      const region = screen.getByTestId('download-status')
      fireEvent.click(screen.getByRole('button', { name: BUTTON }))
      act(() => vi.advanceTimersByTime(50))
      expect(region).toBeEmptyDOMElement()

      // A frost date a year later: the pending message would describe the old file.
      rerender(<CalendarDownload events={scheduleEvents(['tomato'], '2028-05-19')} />)
      act(() => vi.advanceTimersByTime(500))
      expect(region).toBeEmptyDOMElement()

      // A new download still announces as usual.
      fireEvent.click(screen.getByRole('button', { name: BUTTON }))
      act(() => vi.advanceTimersByTime(100))
      expect(region).toHaveTextContent('Calendar file downloaded')
    } finally {
      vi.useRealTimers()
    }
  })
})
