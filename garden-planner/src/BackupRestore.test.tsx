// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { MAX_BACKUP_BYTES } from './lib/backup'
import { emptySlots, type GrowUnit } from './lib/hydroUnits'
import { defaultState, loadState, saveState, type AppState } from './lib/storage'
import { axeViolations, copyIndexHtmlLangAndTitle, MemoryStorage, resetHash } from './test-utils'

// No problem photos, whatever files are in src/assets, so these tests don't depend on assets.
vi.mock('./lib/problemPhotos', () => ({ problemPhotoUrl: () => undefined }))

const TODAY = '2026-12-07'
const RESTORE = 'Restore from a backup file'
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

function tower(): GrowUnit {
  const slots = emptySlots({ levels: 2, slotsPerLevel: 2 })
  slots[0] = { kind: 'catalog', id: 'basil' }
  return { id: 'u1', name: 'Tower', nutrient: 'low', levels: 2, slotsPerLevel: 2, slots }
}

/** Mine: a last frost, tomatoes, 2026 notes and one unit. */
function mine(): AppState {
  return {
    ...defaultState(),
    settings: { lastFrost: '2027-05-05' },
    selectedPlantIds: ['tomato'],
    notes: { '2026': { general: 'Mine 2026', plants: {} } },
    hydroponics: { units: [tower()], plants: [], notes: '' },
  }
}

function storageWith(state: AppState): MemoryStorage {
  const storage = new MemoryStorage()
  saveState(state, storage)
  return storage
}

function renderAt(hash: string, storage: MemoryStorage) {
  window.history.replaceState(null, '', hash)
  const user = userEvent.setup()
  const view = render(<App storage={storage} today={TODAY} />)
  return { user, ...view }
}

function renderSetup(storage: MemoryStorage) {
  return renderAt('#setup', storage)
}

function file(text: string, name = 'garden-planner-backup.json'): File {
  return new File([text], name, { type: 'application/json' })
}

function fullBackup(data: Record<string, unknown>): File {
  return file(JSON.stringify({ app: 'garden-planner', kind: 'backup', version: 3, data }))
}

function fileInput(): HTMLInputElement {
  return screen.getByLabelText(RESTORE)
}

function card(): HTMLElement {
  return screen.getByRole('region', { name: 'Back up and restore' })
}

function message(): HTMLElement {
  return screen.getByTestId('backup-message')
}

/** A backup that clashes with mine on the last frost and the 2026 notes, and adds more. */
const CLASHING = {
  settings: { lastFrost: '2027-05-08' },
  selectedPlantIds: ['pea', 'basil'],
  notes: {
    '2026': { general: 'Backup 2026', plants: {} },
    '2025': { general: 'Backup 2025', plants: {} },
  },
  hydroponics: {
    units: [{ id: 'u3', name: 'Shelf', nutrient: 'any', levels: 1, slotsPerLevel: 3, slots: [] }],
    plants: [],
    notes: '',
  },
}

describe('Back up and restore card', () => {
  it('sits at the bottom of Setup and says what a backup holds', async () => {
    renderSetup(storageWith(mine()))
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings[headings.length - 1]).toBe('Back up and restore')
    expect(card()).toHaveTextContent(
      'frost dates, plants, done tasks, fertilizing settings, notes, and your hydroponic units and plants',
    )
    expect(card()).toHaveTextContent('nothing is uploaded')
    const input = fileInput()
    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('accept', '.json,application/json')
    expect(input).toHaveAccessibleDescription(/nothing is removed/)
    expect(await axeViolations()).toEqual([])
  })

  it('downloads everything as JSON named for today, even with nothing entered', async () => {
    const { user } = renderSetup(new MemoryStorage())
    await user.click(within(card()).getByRole('button', { name: 'Download backup' }))
    expect(clickedLinks).toHaveLength(1)
    expect(clickedLinks[0].download).toBe('garden-planner-backup-2026-12-07.json')
    const blob = createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('application/json;charset=utf-8')
    const saved = JSON.parse(await blob.text())
    expect(saved).toMatchObject({ app: 'garden-planner', kind: 'backup', version: 5, exportedOn: TODAY })
    expect(saved.data).toEqual(JSON.parse(JSON.stringify(defaultState())))
    await waitFor(() => expect(message()).toHaveTextContent('Backup downloaded.'))
  })

  it('puts all my data in the download', async () => {
    const { user } = renderSetup(storageWith(mine()))
    await user.click(within(card()).getByRole('button', { name: 'Download backup' }))
    const saved = JSON.parse(await createObjectURL.mock.calls[0][0].text())
    expect(saved.data).toEqual(JSON.parse(JSON.stringify(mine())))
  })
})

describe('Restoring', () => {
  it('merges a backup with no conflicts straight away and announces what changed', async () => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(
      fileInput(),
      fullBackup({
        settings: { firstFrost: '2027-10-07' },
        selectedPlantIds: ['tomato', 'pea'],
        notes: { '2025': { general: 'Old', plants: {} } },
      }),
    )
    await waitFor(() =>
      expect(message()).toHaveTextContent('Restored: 1 plant, first fall frost, notes for 1 year.'),
    )
    expect(screen.queryByRole('button', { name: 'Keep mine' })).not.toBeInTheDocument()
    const saved = loadState(storage)
    expect(saved.settings).toEqual({ lastFrost: '2027-05-05', firstFrost: '2027-10-07' })
    expect(saved.selectedPlantIds).toEqual(['tomato', 'pea'])
    expect(Object.keys(saved.notes).sort()).toEqual(['2025', '2026'])
    // The form shows the merged frost date.
    expect(screen.getByLabelText(/First fall frost/)).toHaveValue('2027-10-07')
  })

  it('asks once about every conflict; “Use the backup’s” takes them and adds the rest', async () => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(fileInput(), fullBackup(CLASHING))

    const question = await screen.findByText('The backup differs from what’s here for:')
    const block = question.parentElement!
    expect(block).toHaveFocus()
    expect(within(block).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Last spring frost: yours May 5, 2027; backup’s May 8, 2027',
      'General notes, 2026',
    ])
    expect(block).toHaveTextContent('Everything else in the backup is added either way.')
    // Nothing changes until the user chooses.
    expect(loadState(storage)).toEqual(mine())
    expect(await axeViolations()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Use the backup’s' }))
    expect(fileInput()).toHaveFocus()
    expect(screen.queryByText(/differs from what’s here/)).not.toBeInTheDocument()
    await waitFor(() =>
      expect(message()).toHaveTextContent(
        'Restored: 2 plants, last spring frost, notes for 2 years, 1 hydroponic unit added; 2 conflicts replaced with the backup’s.',
      ),
    )
    const saved = loadState(storage)
    expect(saved.settings.lastFrost).toBe('2027-05-08')
    expect(saved.notes['2026'].general).toBe('Backup 2026')
    expect(saved.notes['2025'].general).toBe('Backup 2025')
    expect(saved.hydroponics.units.map((u) => [u.id, u.name])).toEqual([
      ['u1', 'Tower'],
      ['u2', 'Shelf'],
    ])
  })

  it('“Keep mine” keeps my values but still adds what doesn’t conflict', async () => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(fileInput(), fullBackup(CLASHING))
    await user.click(await screen.findByRole('button', { name: 'Keep mine' }))
    await waitFor(() =>
      expect(message()).toHaveTextContent(
        'Restored: 2 plants, notes for 1 year, 1 hydroponic unit added; 2 conflicts kept as yours.',
      ),
    )
    const saved = loadState(storage)
    expect(saved.settings.lastFrost).toBe('2027-05-05')
    expect(saved.notes['2026'].general).toBe('Mine 2026')
    expect(saved.notes['2025'].general).toBe('Backup 2025')
    expect(saved.selectedPlantIds).toEqual(['tomato', 'pea', 'basil'])
  })

  it('Cancel changes nothing and returns focus to the file input', async () => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(fileInput(), fullBackup(CLASHING))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(fileInput()).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Restore cancelled; nothing changed.'))
    expect(loadState(storage)).toEqual(mine())
  })

  it('shows the new list instead of settling if the conflicts change while asking', async () => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(fileInput(), fullBackup(CLASHING))
    await screen.findByText('The backup differs from what’s here for:')
    // While the question is open, the user changes the last frost to the backup's date.
    const lastFrost = screen.getByLabelText(/Last spring frost/)
    await user.clear(lastFrost)
    await user.type(lastFrost, '2027-05-08')

    await user.click(screen.getByRole('button', { name: 'Use the backup’s' }))
    const block = screen.getByText(/The backup differs from what’s here for:/).parentElement!
    expect(block).toHaveFocus()
    expect(block).toHaveTextContent('Your data changed while this was open, so the list has been updated.')
    expect(within(block).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'General notes, 2026',
    ])
    expect(loadState(storage).notes['2026'].general).toBe('Mine 2026')

    await user.click(screen.getByRole('button', { name: 'Keep mine' }))
    await waitFor(() => expect(message()).toHaveTextContent('1 conflict kept as yours.'))
  })

  it('restores an older notes-only backup (version 1 and 2)', async () => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(
      fileInput(),
      file(
        JSON.stringify({
          app: 'garden-planner',
          kind: 'notes',
          version: 2,
          notes: { '2024': { general: 'Notes file', plants: {} } },
          hydroponics: { notes: '', plants: [{ id: 'p1', name: 'Shiso', notes: 'S' }] },
        }),
        'garden-planner-notes-2026-01-01.json',
      ),
    )
    await waitFor(() =>
      expect(message()).toHaveTextContent('Restored: notes for 1 year, 1 hydroponic plant.'),
    )
    let saved = loadState(storage)
    expect(saved.notes['2024'].general).toBe('Notes file')
    expect(saved.hydroponics.plants).toEqual([{ id: 'p1', name: 'Shiso', notes: 'S' }])
    expect(saved.hydroponics.units).toEqual([tower()])
    expect(saved.settings).toEqual(mine().settings)

    await user.upload(
      fileInput(),
      file(JSON.stringify({ app: 'garden-planner', kind: 'notes', version: 1, notes: { '2023': { general: 'v1', plants: {} } } })),
    )
    await waitFor(() => expect(message()).toHaveTextContent('Restored: notes for 1 year.'))
    saved = loadState(storage)
    expect(saved.notes['2023'].general).toBe('v1')
  })

  it.each([
    ['a file that is not a backup', file('{"hello":1}'), "This file isn't a Garden planner backup."],
    ['a file that is not JSON', file('not json'), "This file couldn't be read."],
    [
      'a newer backup',
      file(JSON.stringify({ app: 'garden-planner', kind: 'backup', version: 6, data: {} })),
      'made by a newer version',
    ],
  ])('shows an error tied to the input for %s', async (_, bad, error) => {
    const storage = storageWith(mine())
    const { user } = renderSetup(storage)
    await user.upload(fileInput(), bad)
    await waitFor(() => expect(message()).toHaveTextContent(error))
    expect(message()).toHaveAttribute('aria-live', 'polite')
    expect(fileInput()).toHaveAccessibleDescription(expect.stringContaining(error))
    expect(loadState(storage)).toEqual(mine())
    expect(await axeViolations()).toEqual([])
  })

  it('rejects an oversized file without reading it, and clears the error on a good file', async () => {
    const { user } = renderSetup(storageWith(mine()))
    const big = fullBackup({})
    Object.defineProperty(big, 'size', { value: MAX_BACKUP_BYTES + 1 })
    const text = vi.spyOn(big, 'text')
    await user.upload(fileInput(), big)
    await waitFor(() =>
      expect(fileInput()).toHaveAccessibleDescription(
        expect.stringContaining('This file is too large to be a Garden planner backup.'),
      ),
    )
    expect(text).not.toHaveBeenCalled()

    await user.upload(fileInput(), fullBackup({ selectedPlantIds: ['pea'] }))
    await waitFor(() => expect(message()).toHaveTextContent('Restored: 1 plant.'))
    expect(fileInput()).not.toHaveAccessibleDescription(/too large/)
  })

  it('takes the backup’s values without asking in a browser with nothing entered yet', async () => {
    const storage = new MemoryStorage()
    const { user } = renderSetup(storage)
    await user.upload(
      fileInput(),
      fullBackup({ settings: { lastFrost: '2027-05-05' }, fertilize: { enabled: false, everyWeeks: 4 } }),
    )
    await waitFor(() =>
      expect(message()).toHaveTextContent('Restored: last spring frost, fertilizing settings.'),
    )
    expect(screen.queryByText(/differs from what’s here/)).not.toBeInTheDocument()
    expect(loadState(storage).fertilize).toEqual({ enabled: false, everyWeeks: 4 })
  })

  it('still asks about fertilizing once something has been entered', async () => {
    const storage = storageWith({ ...defaultState(), selectedPlantIds: ['tomato'] })
    const { user } = renderSetup(storage)
    await user.upload(fileInput(), fullBackup({ fertilize: { enabled: false, everyWeeks: 4 } }))
    const block = await screen.findByRole('group', { name: 'The backup differs from what’s here for:' })
    expect(block).toHaveFocus()
    expect(within(block).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Fertilizing reminders: yours on; backup’s off',
      'Fertilizing: yours every 2 weeks; backup’s every 4 weeks',
    ])
    expect(loadState(storage).fertilize).toEqual({ enabled: true, everyWeeks: 2 })
  })

  it('says when a backup has nothing new', async () => {
    const { user } = renderSetup(storageWith(mine()))
    await user.upload(fileInput(), fullBackup({ selectedPlantIds: ['tomato'] }))
    await waitFor(() =>
      expect(message()).toHaveTextContent('Nothing to restore: you already have everything in that backup.'),
    )
  })

  it('round-trips: a download restored into an empty browser gives the same data', async () => {
    const { user, unmount } = renderSetup(storageWith({ ...mine(), view: 'month' }))
    await user.click(within(card()).getByRole('button', { name: 'Download backup' }))
    const text = await createObjectURL.mock.calls[0][0].text()
    unmount()

    const fresh = new MemoryStorage()
    const second = renderSetup(fresh)
    await second.user.upload(fileInput(), file(text))
    await waitFor(() => expect(message()).toHaveTextContent(/^Restored:/))
    // The view stays this browser's own.
    expect(loadState(fresh)).toEqual(mine())
  })
})

describe('Notes page', () => {
  it('has no backup card, only a line pointing to Setup', () => {
    renderAt('#notes', storageWith(mine()))
    expect(screen.queryByRole('region', { name: 'Back up and restore' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(RESTORE)).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Back up everything, including notes, from Setup' })
    expect(link).toHaveAttribute('href', '#setup')
  })
})
