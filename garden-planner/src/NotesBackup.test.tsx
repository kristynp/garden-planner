// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Notes } from './lib/notes'
import { MAX_BACKUP_BYTES } from './lib/notesBackup'
import { defaultHydroponics, type HydroponicsState } from './lib/hydroponics'
import { emptySlots, type GrowUnit, type Slot } from './lib/hydroUnits'
import { defaultState, loadState, saveState } from './lib/storage'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

const TODAY = '2026-12-07'
const DOWNLOAD = 'Download notes backup'
const RESTORE = 'Restore notes from a backup file'
const BLOB_URL = 'blob:garden-planner-test'

let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>
let clickedLinks: HTMLAnchorElement[]
const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL }

beforeEach(() => {
  resetHash()
  copyIndexHtmlLangAndTitle()
  // jsdom implements neither, so stub them, as in CalendarDownload.test.
  createObjectURL = vi.fn<(blob: Blob) => string>(() => BLOB_URL)
  URL.createObjectURL = createObjectURL
  URL.revokeObjectURL = vi.fn<(url: string) => void>()
  clickedLinks = []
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

const MINE: Notes = {
  '2026': { general: 'Mine 2026', plants: { tomato: { worked: 'Cages', change: '' } } },
}

const BACKUP_NOTES: Notes = {
  '2025': { general: 'Backup 2025', plants: {} },
  '2026': { general: 'Backup 2026', plants: { tomato: { worked: '', change: 'Fewer' } } },
}

function storageWith(notes: Notes): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(
    { ...defaultState(), settings: { lastFrost: '2027-05-05' }, selectedPlantIds: ['tomato'], notes },
    storage,
  )
  return storage
}

function renderNotes(storage: MemoryStorage) {
  window.history.replaceState(null, '', '#notes')
  const user = userEvent.setup()
  const view = render(<App storage={storage} today={TODAY} />)
  return { user, ...view }
}

function backupFile(notes: unknown, fields: Record<string, unknown> = {}): File {
  const text = JSON.stringify({ app: 'garden-planner', kind: 'notes', version: 1, notes, ...fields })
  return new File([text], 'garden-planner-notes-2026-01-01.json', { type: 'application/json' })
}

function jsonFile(text: string): File {
  return new File([text], 'notes.json', { type: 'application/json' })
}

function fileInput(): HTMLInputElement {
  return screen.getByLabelText(RESTORE)
}

function backupCard(): HTMLElement {
  return screen.getByRole('region', { name: 'Back up and restore' })
}

function message(): HTMLElement {
  return screen.getByTestId('backup-message')
}

function yearOptions(): string[] {
  return within(screen.getByRole('combobox', { name: 'Year' }))
    .getAllByRole('option')
    .map((o) => o.textContent ?? '')
}

describe('Backup card', () => {
  it('comes after the Plants card and says notes stay local', () => {
    renderNotes(storageWith(MINE))
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings).toEqual(['Season notes', 'Plants', 'Back up and restore'])
    expect(backupCard()).toHaveTextContent(
      'Notes, including your hydroponics notes and plant list, are stored only in this browser',
    )
    expect(backupCard()).toHaveTextContent('nothing is uploaded')
  })

  it('has a real, labelled file input for JSON files', () => {
    renderNotes(storageWith(MINE))
    const input = fileInput()
    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('accept', '.json,application/json')
    expect(input).toHaveAccessibleDescription(
      /A year you already have notes for is replaced whole, not merged, and you’ll be asked first/,
    )
  })
})

describe('notes backup download', () => {
  it('downloads the notes as JSON named for today', async () => {
    const { user } = renderNotes(storageWith(MINE))
    await user.click(screen.getByRole('button', { name: DOWNLOAD }))

    expect(clickedLinks).toHaveLength(1)
    expect(clickedLinks[0].download).toBe('garden-planner-notes-2026-12-07.json')
    const blob = createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('application/json;charset=utf-8')
    expect(JSON.parse(await blob.text())).toEqual({
      app: 'garden-planner',
      kind: 'notes',
      version: 2,
      exportedOn: '2026-12-07',
      notes: MINE,
      hydroponics: { notes: '', plants: [] },
    })
    await waitFor(() => expect(message()).toHaveTextContent('Notes backup downloaded'))
  })

  it('says there is nothing to back up instead of offering a button with no notes', () => {
    renderNotes(storageWith({}))
    expect(screen.queryByRole('button', { name: DOWNLOAD })).not.toBeInTheDocument()
    expect(backupCard()).toHaveTextContent('You have no notes yet, so there’s nothing to back up.')
    // Restoring still works with no notes.
    expect(fileInput()).toBeEnabled()
  })
})

describe('notes restore', () => {
  it('adds new years straight away and announces them, keeping the selected year', async () => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    const backup = { '2024': { general: 'Old', plants: {} }, '2025': BACKUP_NOTES['2025'] }
    await user.upload(fileInput(), backupFile(backup))

    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2024 and 2025.'))
    expect(message()).toHaveAttribute('aria-live', 'polite')
    expect(yearOptions()).toEqual(['2027', '2026', '2025', '2024'])
    expect(screen.getByRole('combobox', { name: 'Year' })).toHaveValue('2027')
    expect(loadState(storage).notes).toEqual({ ...MINE, ...backup })
    expect(fileInput()).not.toHaveAccessibleDescription(/Restored/)
  })

  it('treats a year that is empty here as new', async () => {
    const { user } = renderNotes(storageWith(MINE))
    // Type into 2027 and clear it again: the year exists but is empty.
    const general = screen.getByRole('textbox', { name: 'General notes for 2027' })
    await user.type(general, 'x')
    await user.clear(general)
    await user.upload(fileInput(), backupFile({ '2027': { general: 'From backup', plants: {} } }))
    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2027.'))
    expect(general).toHaveValue('From backup')
  })

  it('asks before replacing a year with notes, and Replace swaps it and announces', async () => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))

    const text = 'This backup has notes for 2025 and 2026. You already have notes for 2026 here.'
    const prompt = await screen.findByText(text)
    expect(prompt).toHaveFocus()
    expect(prompt).toHaveAttribute('tabindex', '-1')
    // Nothing has changed yet, not even the new year.
    expect(loadState(storage).notes).toEqual(MINE)
    expect(yearOptions()).toEqual(['2027', '2026'])

    await user.click(screen.getByRole('button', { name: 'Replace notes for 2026 with the backup' }))
    expect(fileInput()).toHaveFocus()
    expect(screen.queryByText(text)).not.toBeInTheDocument()
    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2025 and 2026.'))
    expect(loadState(storage).notes).toEqual(BACKUP_NOTES)
    expect(yearOptions()).toEqual(['2027', '2026', '2025'])

    await user.selectOptions(screen.getByRole('combobox', { name: 'Year' }), '2026')
    expect(screen.getByRole('textbox', { name: 'General notes for 2026' })).toHaveValue(
      'Backup 2026',
    )
    // The whole year was replaced: the old "Cages" note is gone.
    await user.click(screen.getByRole('button', { name: 'Tomato' }))
    expect(screen.getByRole('textbox', { name: 'Notes for Tomato in 2026' })).toHaveValue('')
  })

  it('changes nothing on Cancel and returns focus to the file input', async () => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))
    await screen.findByText(/You already have notes for 2026 here/)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(fileInput()).toHaveFocus()
    expect(screen.queryByText(/You already have notes/)).not.toBeInTheDocument()
    await waitFor(() => expect(message()).toHaveTextContent('Restore cancelled; nothing changed.'))
    expect(loadState(storage).notes).toEqual(MINE)
    expect(yearOptions()).toEqual(['2027', '2026'])
  })

  it('asks again, keeping typed text, if a new year gets notes while the panel is open', async () => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    const backup: Notes = { ...BACKUP_NOTES, '2027': { general: 'Backup 2027', plants: {} } }
    await user.upload(fileInput(), backupFile(backup))
    await screen.findByText(/You already have notes for 2026 here/)

    // 2027 (the season shown) was new when the panel opened; type a note into it now.
    await user.type(screen.getByRole('textbox', { name: 'General notes for 2027' }), 'Typed')
    const typed = { ...MINE, '2027': { general: 'Typed', plants: {} } }
    expect(loadState(storage).notes).toEqual(typed)

    await user.click(screen.getByRole('button', { name: 'Replace notes for 2026 with the backup' }))
    expect(loadState(storage).notes).toEqual(typed)
    expect(screen.getByRole('textbox', { name: 'General notes for 2027' })).toHaveValue('Typed')
    const prompt = screen.getByText(/^Your notes changed while this was open/)
    expect(prompt).toHaveTextContent(
      'Your notes changed while this was open: you now also have notes for 2027. ' +
        'This backup has notes for 2025, 2026 and 2027. You already have notes for 2026 and 2027 here.',
    )
    expect(prompt).toHaveFocus()
    expect(message()).toBeEmptyDOMElement()

    // Now the user has been told: Replace applies.
    await user.click(
      screen.getByRole('button', { name: 'Replace notes for 2026 and 2027 with the backup' }),
    )
    expect(fileInput()).toHaveFocus()
    await waitFor(() =>
      expect(message()).toHaveTextContent('Restored notes for 2025, 2026 and 2027.'),
    )
    expect(loadState(storage).notes).toEqual(backup)
  })

  it('asks again if a conflicting year is emptied while the panel is open', async () => {
    const mine: Notes = { ...MINE, '2025': { general: 'Mine 2025', plants: {} } }
    const storage = storageWith(mine)
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))
    await screen.findByText(/You already have notes for 2025 and 2026 here/)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Year' }), '2025')
    await user.clear(screen.getByRole('textbox', { name: 'General notes for 2025' }))
    await user.click(
      screen.getByRole('button', { name: 'Replace notes for 2025 and 2026 with the backup' }),
    )
    const prompt = screen.getByText(/^Your notes changed while this was open/)
    expect(prompt).toHaveTextContent('you no longer have notes for 2025.')
    expect(prompt).toHaveTextContent('You already have notes for 2026 here.')
    expect(prompt).toHaveFocus()
    expect(loadState(storage).notes).toEqual(MINE)

    await user.click(screen.getByRole('button', { name: 'Replace notes for 2026 with the backup' }))
    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2025 and 2026.'))
    expect(loadState(storage).notes).toEqual(BACKUP_NOTES)
  })

  it('replaces without asking again once no conflicts are left', async () => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))
    await screen.findByText(/You already have notes for 2026 here/)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Year' }), '2026')
    await user.clear(screen.getByRole('textbox', { name: 'General notes for 2026' }))
    await user.click(screen.getByRole('button', { name: 'Tomato' }))
    await user.clear(screen.getByRole('textbox', { name: 'Notes for Tomato in 2026' }))
    await user.click(screen.getByRole('button', { name: 'Replace notes for 2026 with the backup' }))
    // Nothing here would be overwritten, so the restore goes ahead.
    expect(fileInput()).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2025 and 2026.'))
    expect(loadState(storage).notes).toEqual(BACKUP_NOTES)
  })

  it('says when the backup has no notes', async () => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), backupFile({}))
    await waitFor(() => expect(message()).toHaveTextContent('That backup has no notes.'))
    expect(loadState(storage).notes).toEqual(MINE)
  })

  it.each([
    ['a file that is not a backup', jsonFile('{"hello":1}'), "This file isn't a Garden planner notes backup."],
    ['a file that is not JSON', jsonFile('not json'), "This file couldn't be read."],
    ['a newer backup', backupFile(BACKUP_NOTES, { version: 3 }), 'made by a newer version'],
  ])('shows an error tied to the input for %s', async (_, file, error) => {
    const storage = storageWith(MINE)
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), file)
    await waitFor(() => expect(message()).toHaveTextContent(error))
    expect(message()).toHaveAttribute('aria-live', 'polite')
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(error))
    expect(loadState(storage).notes).toEqual(MINE)
  })

  it('rejects an oversized file without reading it', async () => {
    const { user } = renderNotes(storageWith(MINE))
    const file = backupFile(BACKUP_NOTES)
    Object.defineProperty(file, 'size', { value: MAX_BACKUP_BYTES + 1 })
    const text = vi.spyOn(file, 'text')
    await user.upload(fileInput(), file)
    await waitFor(() =>
      expect(fileInput()).toHaveAccessibleDescription(
        expect.stringContaining('This file is too large to be a Garden planner notes backup.'),
      ),
    )
    expect(text).not.toHaveBeenCalled()
  })

  it('clears the error once a good file is chosen', async () => {
    const { user } = renderNotes(storageWith({}))
    await user.upload(fileInput(), jsonFile('nope'))
    await waitFor(() => expect(message()).toHaveTextContent("couldn't be read"))
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))
    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2025 and 2026.'))
    expect(fileInput()).not.toHaveAccessibleDescription(/couldn't be read/)
  })

  it('accepts the same file twice, re-announcing the result', async () => {
    const { user } = renderNotes(storageWith(MINE))
    const file = backupFile(BACKUP_NOTES)
    await user.upload(fileInput(), file)
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(message()).toHaveTextContent('Restore cancelled'))
    expect(fileInput().value).toBe('')

    await user.upload(fileInput(), file)
    // Cleared first, so the same message is announced again.
    expect(message()).toBeEmptyDOMElement()
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(message()).toHaveTextContent('Restore cancelled'))
  })

  it('keeps restored notes after a remount', async () => {
    const storage = storageWith(MINE)
    const { user, unmount } = renderNotes(storage)
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))
    await user.click(
      await screen.findByRole('button', { name: 'Replace notes for 2026 with the backup' }),
    )
    unmount()

    renderNotes(storage)
    expect(yearOptions()).toEqual(['2027', '2026', '2025'])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Year' }), '2025')
    expect(screen.getByRole('textbox', { name: 'General notes for 2025' })).toHaveValue(
      'Backup 2025',
    )
  })
})

describe('Backup card accessibility', () => {
  it('has no axe violations normally and with no notes', async () => {
    renderNotes(storageWith(MINE))
    expect(await axeViolations()).toEqual([])
    cleanup()
    renderNotes(storageWith({}))
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations while asking to confirm', async () => {
    const { user } = renderNotes(storageWith(MINE))
    await user.upload(fileInput(), backupFile(BACKUP_NOTES))
    await screen.findByText(/You already have notes for 2026 here/)
    expect(await axeViolations()).toEqual([])
  })

  it('has no axe violations while showing an error', async () => {
    const { user } = renderNotes(storageWith(MINE))
    await user.upload(fileInput(), jsonFile('nope'))
    await waitFor(() => expect(message()).toHaveTextContent("couldn't be read"))
    expect(await axeViolations()).toEqual([])
  })
})

describe('hydroponics notes in backups', () => {
  const HYDRO = {
    notes: 'Backup: top off on Sundays.',
    plants: [
      { id: 'p1', name: 'Basil', notes: 'Backup basil' },
      { id: 'p2', name: 'Shiso', notes: 'Backup shiso' },
    ],
  }

  function hydroFile(notes: unknown, hydroponics: unknown): File {
    return backupFile(notes, { version: 2, hydroponics })
  }

  /** A 6×6 unit with one slot filled. */
  function unitWith(index: number, slot: Slot): GrowUnit {
    const slots = emptySlots({ levels: 6, slotsPerLevel: 6 })
    slots[index] = slot
    return { id: 'u1', name: 'Tower', nutrient: 'any', levels: 6, slotsPerLevel: 6, slots }
  }

  function storageWithHydro(hydroponics: Partial<HydroponicsState>, notes: Notes = {}): MemoryStorage {
    const storage = new MemoryStorage()
    saveState(
      {
        ...defaultState(),
        settings: { lastFrost: '2027-05-05' },
        notes,
        hydroponics: { ...defaultHydroponics(), ...hydroponics },
      },
      storage,
    )
    return storage
  }

  it('says hydroponics plants merge by name and slots stay', () => {
    renderNotes(storageWith(MINE))
    expect(fileInput()).toHaveAccessibleDescription(
      /Hydroponics plants are matched by name and none are removed; your units’ slots don’t change\./,
    )
  })

  it('backs up hydroponics notes and plants without the slots, even with no year notes', async () => {
    const { user } = renderNotes(
      storageWithHydro({
        notes: 'Mine',
        plants: [{ id: 'p1', name: 'Lemon balm', notes: 'Spreads' }],
        units: [unitWith(0, { kind: 'entry', id: 'p1' })],
      }),
    )
    await user.click(screen.getByRole('button', { name: DOWNLOAD }))
    const data = JSON.parse(await createObjectURL.mock.calls[0][0].text())
    expect(data.version).toBe(2)
    expect(data.notes).toEqual({})
    expect(data.hydroponics).toEqual({
      notes: 'Mine',
      plants: [{ id: 'p1', name: 'Lemon balm', notes: 'Spreads' }],
    })
    expect(JSON.stringify(data)).not.toContain('units')
  })

  it('restores hydroponics notes without asking when they replace nothing, keeping slots', async () => {
    const storage = storageWithHydro({
      plants: [{ id: 'p1', name: 'Lemon balm', notes: '' }],
      units: [unitWith(3, { kind: 'entry', id: 'p1' })],
    })
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), hydroFile(BACKUP_NOTES, HYDRO))

    expect(screen.queryByRole('button', { name: /^Replace/ })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(message()).toHaveTextContent('Restored notes for 2025, 2026 and hydroponics.'),
    )
    const saved = loadState(storage)
    expect(saved.notes).toEqual(BACKUP_NOTES)
    expect(saved.hydroponics.notes).toBe(HYDRO.notes)
    expect(saved.hydroponics.plants).toEqual([
      { id: 'p1', name: 'Lemon balm', notes: '' },
      { id: 'p2', name: 'Basil', notes: 'Backup basil' },
      { id: 'p3', name: 'Shiso', notes: 'Backup shiso' },
    ])
    expect(saved.hydroponics.units[0].slots[3]).toEqual({ kind: 'entry', id: 'p1' })
  })

  it('asks before replacing hydroponics notes; Cancel changes nothing', async () => {
    const storage = storageWithHydro({ notes: 'Mine' })
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), hydroFile({}, HYDRO))

    const question = screen.getByText(
      'This backup has notes for hydroponics. You already have notes for hydroponics here.',
    )
    expect(question).toHaveFocus()
    expect(await axeViolations()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(loadState(storage).hydroponics.notes).toBe('Mine')
    expect(loadState(storage).hydroponics.plants).toEqual([])
  })

  it('replaces hydroponics notes with years when confirmed, keeping plants only here', async () => {
    const storage = storageWithHydro(
      {
        notes: 'Mine',
        plants: [
          { id: 'p1', name: 'basil', notes: 'Mine basil' },
          { id: 'p2', name: 'Mint', notes: 'Mine mint' },
        ],
      },
      MINE,
    )
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), hydroFile(BACKUP_NOTES, HYDRO))
    expect(
      screen.getByText(
        'This backup has notes for 2025, 2026 and hydroponics. You already have notes for 2026 and hydroponics here.',
      ),
    ).toHaveFocus()
    await user.click(
      screen.getByRole('button', { name: 'Replace notes for 2026 and hydroponics with the backup' }),
    )
    await waitFor(() =>
      expect(message()).toHaveTextContent('Restored notes for 2025, 2026 and hydroponics.'),
    )
    const saved = loadState(storage)
    expect(saved.notes).toEqual(BACKUP_NOTES)
    expect(saved.hydroponics.notes).toBe(HYDRO.notes)
    expect(saved.hydroponics.plants).toEqual([
      { id: 'p1', name: 'Basil', notes: 'Backup basil' },
      { id: 'p2', name: 'Mint', notes: 'Mine mint' },
      { id: 'p3', name: 'Shiso', notes: 'Backup shiso' },
    ])
  })

  it('restores a version 1 backup exactly as before, leaving hydroponics alone', async () => {
    const storage = storageWithHydro({ notes: 'Mine', plants: [{ id: 'p1', name: 'Basil', notes: 'B' }] })
    const { user } = renderNotes(storage)
    await user.upload(fileInput(), backupFile(BACKUP_NOTES, { hydroponics: HYDRO }))
    await waitFor(() => expect(message()).toHaveTextContent('Restored notes for 2025 and 2026.'))
    const saved = loadState(storage)
    expect(saved.notes).toEqual(BACKUP_NOTES)
    expect(saved.hydroponics.notes).toBe('Mine')
    expect(saved.hydroponics.plants).toEqual([{ id: 'p1', name: 'Basil', notes: 'B' }])
  })

  it('says there are no notes for a version 2 backup with nothing in it', async () => {
    const { user } = renderNotes(storageWith(MINE))
    await user.upload(fileInput(), hydroFile({}, { notes: ' ', plants: [] }))
    await waitFor(() => expect(message()).toHaveTextContent('That backup has no notes.'))
  })
})
