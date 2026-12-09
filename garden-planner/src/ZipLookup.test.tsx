// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { CACHE_FALLBACK_NOTICE, FROST_LOOKUP_ERRORS, type FetchLike, type FrostLookupCache } from './lib/frostLookup'
import { DENVER_NORMALS_RESPONSE, DENVER_SEARCH_RESPONSE, KEY_WEST_NORMALS_RESPONSE } from './lib/noaa.fixtures'
import { FROST_LOOKUP_KEY, loadFrostLookupCache, loadState, saveFrostLookupCache } from './lib/storage'
import { parseZipCentroids } from './lib/zip'
import { axeViolations, copyIndexHtmlLangAndTitle, goToPage, MemoryStorage, resetHash, setDate } from './test-utils'

beforeEach(resetHash)
afterEach(() => {
  cleanup()
  resetHash()
})

const TODAY = '2026-12-07'

const CENTROIDS = parseZipCentroids(['80202,39.752,-104.998', '33040,24.585,-81.75'].join('\n'))

const EMPTY_SEARCH = { count: 0, totalCount: 15616, results: [] }

const KEY_WEST_SEARCH = {
  results: [
    {
      location: { coordinates: [-81.7514, 24.5571], type: 'point' },
      stations: [{ id: 'USW00012836', name: 'KEY WEST INTL AP, FL US' }],
    },
  ],
}

/** Denver normals where the nearest station has no first frost value. */
const DENVER_NO_FIRST_FROST = DENVER_NORMALS_RESPONSE.map((row) =>
  row.STATION === 'USC00052223' ? { ...row, 'ANN-TMIN-PRBFST-T32FP30': ' -9999.0' } : row,
)

const DENVER_MESSAGE =
  'Filled in last frost May 4, 2027 and first frost October 6, 2027 from NOAA station Denver Water Dept, CO, 2 miles from your ZIP code.'

/**
 * A fake fetch: `search` answers every station search, `normals` the data request; 'fail'
 * makes the request reject. A spy, so calls can be counted.
 */
function fakeFetch(search: unknown = DENVER_SEARCH_RESPONSE, normals: unknown = DENVER_NORMALS_RESPONSE) {
  return vi.fn<FetchLike>((url) => {
    const reply = url.includes('/search/') ? search : normals
    if (reply === 'fail') return Promise.reject(new TypeError('Failed to fetch'))
    return Promise.resolve({ ok: true, json: () => Promise.resolve(reply) })
  })
}

function setup(options: { fetchFn?: FetchLike; storage?: MemoryStorage } = {}) {
  const storage = options.storage ?? new MemoryStorage()
  const fetchFn = options.fetchFn ?? fakeFetch()
  const loadZipCentroids = vi.fn(() => Promise.resolve(CENTROIDS))
  const user = userEvent.setup()
  render(
    <App storage={storage} today={TODAY} fetchFn={fetchFn} loadZipCentroids={loadZipCentroids} />,
  )
  return { user, storage, fetchFn, loadZipCentroids }
}

function zipField(): HTMLElement {
  return screen.getByRole('textbox', { name: 'ZIP code' })
}

function lookupButton(): HTMLElement {
  return screen.getByRole('button', { name: /look(ing)? up/i })
}

function message(): HTMLElement {
  return screen.getByTestId('zip-message')
}

async function lookUp(user: ReturnType<typeof userEvent.setup>, zip: string) {
  await user.clear(zipField())
  await user.type(zipField(), zip)
  await user.click(lookupButton())
}

const DENVER_CACHE: FrostLookupCache = {
  zip: '80202',
  fetchedOn: '2025-01-01',
  station: {
    id: 'USC00052223',
    name: 'DENVER WATER DEPT, CO US',
    distanceMiles: 2,
    lastFrost: '05/04',
    firstFrost: '10/06',
  },
}

describe('ZIP code frost date lookup', () => {
  it('shows a labelled ZIP field and button before the frost date fields, and help text', () => {
    setup()
    const field = zipField()
    expect(field).toHaveAttribute('inputmode', 'numeric')
    expect(field).toHaveAttribute('autocomplete', 'postal-code')
    expect(field).toHaveAccessibleDescription(/nearest NOAA weather station’s 1991–2020 averages/)
    expect(field).toHaveAccessibleDescription(/ZIP code isn’t sent anywhere; NOAA gets only the area around it/)
    expect(field).toHaveAccessibleDescription(/change the dates by hand/)
    const lastFrost = screen.getByLabelText(/last spring frost/i)
    expect(field.compareDocumentPosition(lastFrost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(lookupButton().compareDocumentPosition(lastFrost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('makes no request on page load', () => {
    const { fetchFn, loadZipCentroids } = setup({ storage: storageWithCache(DENVER_CACHE) })
    expect(fetchFn).not.toHaveBeenCalled()
    expect(loadZipCentroids).not.toHaveBeenCalled()
  })

  it('fills both frost dates, shows the station, saves the lookup and updates the plan', async () => {
    const { user, storage } = setup()
    await user.click(screen.getByRole('checkbox', { name: 'Spring Tomato' }))
    await lookUp(user, '80202')

    await waitFor(() => expect(message()).toHaveTextContent(DENVER_MESSAGE))
    // Today is past May 4, 2026, so the next upcoming last frost is in 2027.
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-04')
    expect(screen.getByLabelText(/first fall frost/i)).toHaveValue('2027-10-06')
    expect(message()).not.toHaveClass('lookup-error')
    expect(zipField()).not.toHaveAttribute('aria-invalid')
    // Saved like typed dates, and the lookup is cached.
    expect(loadState(storage).settings).toMatchObject({ lastFrost: '2027-05-04', firstFrost: '2027-10-06' })
    expect(loadFrostLookupCache(storage)).toMatchObject({ zip: '80202', fetchedOn: TODAY })

    await goToPage(user, 'My plan')
    expect(screen.getByRole('status')).toHaveTextContent('3 planting dates for 1 plant.')
  })

  it('keeps the year of a last frost date already entered', async () => {
    const { user } = setup()
    setDate(/last spring frost/i, '2026-04-20')
    await lookUp(user, '80202')
    await waitFor(() => expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2026-05-04'))
    expect(screen.getByLabelText(/first fall frost/i)).toHaveValue('2026-10-06')
  })

  it('leaves the first frost field as it is, and says so, when NOAA has no first frost', async () => {
    const { user } = setup({ fetchFn: fakeFetch(DENVER_SEARCH_RESPONSE, DENVER_NO_FIRST_FROST) })
    setDate(/first fall frost/i, '2027-09-30')
    await lookUp(user, '80202')

    await waitFor(() => expect(message()).toHaveTextContent('first frost field was not changed'))
    expect(message()).toHaveTextContent('Filled in last frost May 4, 2027 from NOAA station Denver Water Dept, CO')
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-04')
    expect(screen.getByLabelText(/first fall frost/i)).toHaveValue('2027-09-30')
  })

  it.each([
    { reason: 'invalidZip', zip: '8020', fetchFn: fakeFetch(), invalid: true },
    { reason: 'zipNotFound', zip: '12345', fetchFn: fakeFetch(), invalid: true },
    { reason: 'noStation', zip: '80202', fetchFn: fakeFetch(EMPTY_SEARCH), invalid: false },
    { reason: 'noFrostData', zip: '33040', fetchFn: fakeFetch(KEY_WEST_SEARCH, KEY_WEST_NORMALS_RESPONSE), invalid: false },
    { reason: 'network', zip: '80202', fetchFn: fakeFetch('fail'), invalid: false },
  ] as const)('shows the $reason error as text tied to the ZIP field', async ({ reason, zip, fetchFn, invalid }) => {
    const { user } = setup({ fetchFn })
    setDate(/last spring frost/i, '2027-05-10')
    await lookUp(user, zip)

    const text = FROST_LOOKUP_ERRORS[reason]
    await waitFor(() => expect(message()).toHaveTextContent(text))
    expect(zipField()).toHaveAccessibleDescription(expect.stringContaining(text))
    expect(zipField().getAttribute('aria-describedby')?.split(' ')).toContain('zip-message')
    expect(message()).toHaveClass('lookup-error')
    if (invalid) expect(zipField()).toHaveAttribute('aria-invalid', 'true')
    else expect(zipField()).not.toHaveAttribute('aria-invalid')
    // Manual entry is untouched and still works.
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-10')
    setDate(/last spring frost/i, '2027-05-12')
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-12')
  })

  it('catches an invalid ZIP code before any request', async () => {
    const { user, fetchFn, loadZipCentroids } = setup()
    await lookUp(user, 'abcde')
    await waitFor(() => expect(message()).toHaveTextContent(FROST_LOOKUP_ERRORS.invalidZip))
    expect(fetchFn).not.toHaveBeenCalled()
    expect(loadZipCentroids).not.toHaveBeenCalled()
  })

  it('shows Looking up… while loading, keeps focus, and ignores more presses', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const inner = fakeFetch()
    const fetchFn = vi.fn<FetchLike>(async (url, init) => {
      await gate
      return inner(url, init)
    })
    const { user } = setup({ fetchFn })
    await lookUp(user, '80202')

    const button = await screen.findByRole('button', { name: 'Looking up…' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveFocus()
    await waitFor(() => expect(message()).toHaveTextContent('Looking up frost dates…'))
    await user.click(button)
    await user.type(zipField(), '{Enter}')
    expect(fetchFn).toHaveBeenCalledTimes(1)

    release()
    await waitFor(() => expect(message()).toHaveTextContent(DENVER_MESSAGE))
    expect(lookupButton()).toHaveTextContent('Look up frost dates')
    expect(lookupButton()).toHaveAttribute('aria-disabled', 'false')
    // One search plus one normals request: the extra presses started nothing.
    expect(fetchFn).toHaveBeenCalledTimes(2)
  })

  it('falls back to the saved lookup with a notice when NOAA can’t be reached', async () => {
    const storage = storageWithCache(DENVER_CACHE)
    const { user } = setup({ storage, fetchFn: fakeFetch('fail') })
    await user.click(lookupButton())

    await waitFor(() => expect(message()).toHaveTextContent(`${CACHE_FALLBACK_NOTICE} ${DENVER_MESSAGE}`))
    expect(screen.getByLabelText(/last spring frost/i)).toHaveValue('2027-05-04')
    // The older saved lookup is kept as it was.
    expect(loadFrostLookupCache(storage)?.fetchedOn).toBe('2025-01-01')
  })

  it('pre-fills the ZIP code from the saved lookup', () => {
    setup({ storage: storageWithCache(DENVER_CACHE) })
    expect(zipField()).toHaveValue('80202')
  })

  it('starts with an empty ZIP field without a saved lookup', () => {
    setup()
    expect(zipField()).toHaveValue('')
  })

  it('looks up on Enter in the ZIP field and submits nothing else', async () => {
    const { user, fetchFn } = setup()
    setDate(/last spring frost/i, '2027-05-10')
    const submits: EventTarget[] = []
    const onSubmit = (e: Event) => submits.push(e.target as EventTarget)
    document.addEventListener('submit', onSubmit)
    try {
      await user.type(zipField(), '80202{Enter}')
      await waitFor(() => expect(message()).toHaveTextContent('Filled in last frost May 4, 2027'))
    } finally {
      document.removeEventListener('submit', onSubmit)
    }
    expect(fetchFn).toHaveBeenCalled()
    expect(submits).toHaveLength(1)
    expect(submits[0]).toBe(zipField().closest('form'))
    expect(window.location.hash).toBe('')
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Setup')
  })

  it('announces the result and errors in the page’s one status region, clearing it first', async () => {
    const { user } = setup()
    const status = screen.getByRole('status')
    expect(status).toBe(message())
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(status).toBeEmptyDOMElement()

    await lookUp(user, '80202')
    await waitFor(() => expect(status).toHaveTextContent(DENVER_MESSAGE))
    // The same lookup again: cleared, then set to the same text, so it is announced again.
    await user.click(lookupButton())
    expect(status).not.toHaveTextContent(DENVER_MESSAGE)
    await waitFor(() => expect(status).toHaveTextContent(DENVER_MESSAGE))

    await lookUp(user, '1')
    await waitFor(() => expect(status).toHaveTextContent(FROST_LOOKUP_ERRORS.invalidZip))
  })

  it('has no axe violations after a lookup and after an error', async () => {
    copyIndexHtmlLangAndTitle()
    const { user } = setup()
    expect(await axeViolations()).toEqual([])
    await lookUp(user, '80202')
    await waitFor(() => expect(message()).toHaveTextContent(DENVER_MESSAGE))
    expect(await axeViolations()).toEqual([])
    await lookUp(user, '123')
    await waitFor(() => expect(message()).toHaveTextContent(FROST_LOOKUP_ERRORS.invalidZip))
    expect(await axeViolations()).toEqual([])
  })
})

function storageWithCache(cache: FrostLookupCache): MemoryStorage {
  const storage = new MemoryStorage()
  saveFrostLookupCache(cache, storage)
  expect(storage.getItem(FROST_LOOKUP_KEY)).not.toBeNull()
  return storage
}
