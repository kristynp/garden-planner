import type { IsoDate } from '../lib/dates'
import type { FetchLike } from '../lib/frostLookup'
import type { SeasonFrostDates } from '../lib/frostSeason'
import type { StorageLike, StoredSettings } from '../lib/storage'
import type { ZipCentroids } from '../lib/zip'
import { ZipLookup } from './ZipLookup'

const ALMANAC_FROST_DATES_URL = 'https://www.almanac.com/gardening/frostdates'

type Props = {
  settings: StoredSettings
  onLastFrostChange: (value: string) => void
  onFirstFrostChange: (value: string) => void
  /** Fills in the frost dates from a ZIP code lookup. */
  onLookupFill: (dates: SeasonFrostDates) => void
  today: IsoDate
  storage?: StorageLike
  fetchFn?: FetchLike
  loadCentroids?: () => Promise<ZipCentroids>
}

export function SettingsForm({
  settings,
  onLastFrostChange,
  onFirstFrostChange,
  onLookupFill,
  today,
  storage,
  fetchFn,
  loadCentroids,
}: Props) {
  const { lastFrost, firstFrost } = settings
  return (
    <section className="card" aria-labelledby="settings-heading">
      <h3 id="settings-heading">Frost dates</h3>
      <p className="hint">Your plan uses these dates exactly as you enter them.</p>

      <ZipLookup
        lastFrost={lastFrost}
        today={today}
        storage={storage}
        fetchFn={fetchFn}
        loadCentroids={loadCentroids}
        onFill={onLookupFill}
      />

      <p className="hint">
        Or look up your average frost dates at the{' '}
        <a href={ALMANAC_FROST_DATES_URL} target="_blank" rel="noopener noreferrer">
          Farmer's Almanac frost date lookup (opens in a new tab)
        </a>
        , then enter them here.
      </p>

      <div className="fields">
        <div className="field">
          <label htmlFor="last-frost">Last spring frost (required)</label>
          <input
            id="last-frost"
            type="date"
            required
            value={lastFrost ?? ''}
            onChange={(e) => onLastFrostChange(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="first-frost">First fall frost (optional)</label>
          <input
            id="first-frost"
            type="date"
            value={firstFrost ?? ''}
            aria-describedby="first-frost-hint"
            onChange={(e) => onFirstFrostChange(e.target.value)}
          />
        </div>
      </div>
      {/* Under the grid, not in the field: each field is a two-row subgrid (label, input). */}
      <p id="first-frost-hint" className="hint fields-hint">
        First fall frost: needed for anything ticked under Fall.
      </p>
    </section>
  )
}
