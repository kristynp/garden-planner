import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { IsoDate } from '../lib/dates'
import { FROST_LOOKUP_ERRORS, lookupFrostDates, type FetchLike, type FrostLookupErrorReason } from '../lib/frostLookup'
import { lookupFilledMessage } from '../lib/frostLookupText'
import { seasonFrostDates, type SeasonFrostDates } from '../lib/frostSeason'
import { loadFrostLookupCache, saveFrostLookupCache, type StorageLike } from '../lib/storage'
import { normalizeZip, type ZipCentroids } from '../lib/zip'

/** Delay before re-setting the message, so screen readers see a change every time. */
const ANNOUNCE_DELAY_MS = 100

/** Errors about what was typed in the ZIP field, so the field is marked invalid. */
const ZIP_FIELD_ERRORS: ReadonlySet<FrostLookupErrorReason> = new Set(['invalidZip', 'zipNotFound'])

const browserFetch: FetchLike = (url, init) => window.fetch(url, init)

type Props = {
  /** The last frost date entered now, if any; its year is kept (see frostSeasonYear). */
  lastFrost: string | undefined
  today: IsoDate
  /** Injected in tests; defaults to the browser's localStorage. */
  storage?: StorageLike
  /** Injected in tests; defaults to the browser's fetch. */
  fetchFn?: FetchLike
  /** Injected in tests; defaults to loading the bundled ZIP list. */
  loadCentroids?: () => Promise<ZipCentroids>
  /** Fills the frost date fields; `firstFrost` is missing when NOAA has none. */
  onFill: (dates: SeasonFrostDates) => void
}

type Message = { text: string; error?: FrostLookupErrorReason }

/**
 * ZIP code -> frost dates. Runs only when the user asks (the button, or Enter in the field).
 * The result or error stays under the button and is announced politely.
 */
export function ZipLookup({ lastFrost, today, storage, fetchFn, loadCentroids, onFill }: Props) {
  const [zip, setZip] = useState(() => loadFrostLookupCache(storage)?.zip ?? '')
  const [loading, setLoading] = useState(false)
  // Also kept in a ref, so two quick presses can't both start a lookup.
  const busy = useRef(false)
  const [message, setMessage] = useState<Message | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // False once the Setup page is left, so a lookup still running then changes nothing.
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
    }
  }, [])

  /** Clears the message, then sets it, so a repeat of the same text is announced again. */
  function announce(next: Message) {
    clearTimeout(timer.current)
    setMessage(undefined)
    timer.current = setTimeout(() => setMessage(next), ANNOUNCE_DELAY_MS)
  }

  function showError(reason: FrostLookupErrorReason) {
    announce({ text: FROST_LOOKUP_ERRORS[reason], error: reason })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // The lookup only; nothing else on the page is submitted.
    event.preventDefault()
    if (busy.current) return
    if (normalizeZip(zip) === undefined) {
      showError('invalidZip')
      return
    }
    // Read now, so the year rule uses the date as it was when the user asked.
    const enteredLastFrost = lastFrost
    busy.current = true
    setLoading(true)
    announce({ text: 'Looking up frost dates…' })
    const result = await lookupFrostDates({
      zip,
      // Only a placeholder: the dates are placed in a season below, once NOAA's month and
      // day are known.
      seasonYear: today.slice(0, 4),
      today,
      fetch: fetchFn ?? browserFetch,
      cached: loadFrostLookupCache(storage),
      loadCentroids,
    })
    busy.current = false
    // Saving the cache touches no React state, so do it even if the page was left.
    if (result.ok && result.source === 'noaa') saveFrostLookupCache(result.cache, storage)
    if (!mounted.current) return
    setLoading(false)
    if (!result.ok) {
      showError(result.reason)
      return
    }
    const dates = seasonFrostDates(result.station, enteredLastFrost, today)
    onFill(dates)
    announce({ text: lookupFilledMessage(dates, result.station, result.notice) })
  }

  const isError = message?.error !== undefined
  const zipInvalid = message?.error !== undefined && ZIP_FIELD_ERRORS.has(message.error)
  return (
    <form className="zip-lookup" onSubmit={(e) => void handleSubmit(e)}>
      <div className="zip-row">
        <div className="zip-field">
          <label htmlFor="zip-code">ZIP code</label>
          <input
            id="zip-code"
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            value={zip}
            aria-describedby={isError ? 'zip-hint zip-message' : 'zip-hint'}
            aria-invalid={zipInvalid ? true : undefined}
            onChange={(e) => setZip(e.target.value)}
          />
        </div>
        {/* aria-disabled, not disabled, while loading: the button keeps focus. */}
        <button type="submit" aria-disabled={loading}>
          {loading ? 'Looking up…' : 'Look up frost dates'}
        </button>
      </div>
      <p id="zip-hint" className="hint">
        Fills in the dates below from the nearest NOAA weather station’s 1991–2020 averages.
        Your ZIP code isn’t sent anywhere; NOAA gets only the area around it, to find the
        nearest station. You can still change the dates by hand.
      </p>
      {/* The only status region on the Setup page. */}
      <p
        id="zip-message"
        role="status"
        className={isError ? 'lookup-message lookup-error' : 'lookup-message'}
        data-testid="zip-message"
      >
        {message?.text}
      </p>
    </form>
  )
}
