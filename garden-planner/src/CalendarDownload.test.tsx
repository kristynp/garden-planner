// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, setDate } from './test-utils'

const TODAY = '2026-12-04'
const BUTTON = 'Download calendar file (.ics)'
const BLOB_URL = 'blob:garden-planner-test'

let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>
let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>
let clickedLinks: HTMLAnchorElement[]
const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL }

beforeEach(() => {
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
  vi.restoreAllMocks()
  Object.assign(URL, original)
})

async function renderTomato() {
  const user = userEvent.setup()
  render(<App storage={new MemoryStorage()} today={TODAY} />)
  setDate(/last spring frost/i, '2027-05-05')
  await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
  return user
}

describe('calendar file download', () => {
  it('appears only when there are events', async () => {
    const user = userEvent.setup()
    render(<App storage={new MemoryStorage()} today={TODAY} />)
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()

    setDate(/last spring frost/i, '2027-05-05')
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    expect(screen.getByRole('button', { name: BUTTON })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Calendar' }))
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
    expect(screen.queryByRole('button', { name: BUTTON })).not.toBeInTheDocument()
  })

  it('describes the button with a visible hint and offers import help', async () => {
    await renderTomato()
    expect(screen.getByRole('button', { name: BUTTON })).toHaveAccessibleDescription(
      /reminder at 9:00 on the day each task’s window opens/,
    )
    const help = screen.getByText('How to import the calendar file').closest('details')
    expect(help).toHaveTextContent('File > Import')
    expect(help).toHaveTextContent('Settings > Import & export > Import')
    expect(help).toHaveTextContent('separate calendar')
    expect(help).toHaveTextContent(/Apple Calendar updates the events and reminders/)
    expect(help).toHaveTextContent(
      'it never removes events. If you see duplicates, or tasks for plants you removed, delete the Garden calendar and import the new file.',
    )
    expect(help).toHaveTextContent(/Google Calendar may ignore the file’s 9:00 reminders/)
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
      'TRIGGER:PT9H',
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
    render(<App storage={new MemoryStorage()} today={TODAY} />)
    // Buffered last frost Feb 1, 2027: tomatoes start indoors in early December 2026.
    setDate(/last spring frost/i, '2027-01-18')
    await user.click(screen.getByRole('checkbox', { name: 'Tomato' }))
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

  it('clears the message when the schedule changes', async () => {
    const user = await renderTomato()
    const region = screen.getByTestId('download-status')
    await user.click(screen.getByRole('button', { name: BUTTON }))
    await waitFor(() => expect(region).toHaveTextContent('Calendar file downloaded'))

    await user.click(screen.getByRole('checkbox', { name: 'Pepper' }))
    expect(screen.getByTestId('download-status')).toBeEmptyDOMElement()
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
    await user.click(screen.getByRole('button', { name: 'Calendar' }))
    expect(screen.getByRole('button', { name: BUTTON })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })
})
