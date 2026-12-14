import { useState } from 'react'
import type { IsoDate } from '../lib/dates'
import {
  FERTILIZE_WEEKS_ERROR,
  MAX_FERTILIZE_WEEKS,
  MIN_FERTILIZE_WEEKS,
  parseFertilizeWeeks,
  type FertilizeSettings,
} from '../lib/fertilize'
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
  fertilize: FertilizeSettings
  /** Called with valid changes only; a weeks value being typed that isn't valid yet is kept here. */
  onFertilizeChange: (patch: Partial<FertilizeSettings>) => void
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
  fertilize,
  onFertilizeChange,
  today,
  storage,
  fetchFn,
  loadCentroids,
}: Props) {
  const { lastFrost, firstFrost } = settings
  // What's in the weeks field, which may be empty or invalid while the user types. Only
  // valid values are saved; the plan keeps using the last valid one meanwhile.
  const [weeksText, setWeeksText] = useState(() => String(fertilize.everyWeeks))
  // An empty field is only an error once the user leaves it, so clearing it to type a new
  // number doesn't flash an error.
  const [weeksBlurred, setWeeksBlurred] = useState(false)
  const weeksInvalid =
    parseFertilizeWeeks(weeksText) === undefined && (weeksText.trim() !== '' || weeksBlurred)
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

      <fieldset className="fertilize-settings">
        <legend>Fertilizing</legend>
        <div className="check-field">
          <input
            id="fertilize-enabled"
            type="checkbox"
            checked={fertilize.enabled}
            onChange={(e) => onFertilizeChange({ enabled: e.currentTarget.checked })}
          />
          <label htmlFor="fertilize-enabled">Remind me to fertilize</label>
        </div>
        <div className="interval-field">
          {/* Named "Fertilize every weeks" by the text on both sides of the input. */}
          <label id="fertilize-weeks-label" htmlFor="fertilize-weeks">
            Fertilize every
          </label>
          <input
            id="fertilize-weeks"
            type="number"
            inputMode="numeric"
            min={MIN_FERTILIZE_WEEKS}
            max={MAX_FERTILIZE_WEEKS}
            step={1}
            value={weeksText}
            aria-labelledby="fertilize-weeks-label fertilize-weeks-unit"
            aria-describedby={
              weeksInvalid ? 'fertilize-weeks-error fertilize-hint' : 'fertilize-hint'
            }
            aria-invalid={weeksInvalid ? true : undefined}
            onChange={(e) => {
              const text = e.currentTarget.value
              setWeeksText(text)
              setWeeksBlurred(false)
              const weeks = parseFertilizeWeeks(text)
              if (weeks !== undefined) onFertilizeChange({ everyWeeks: weeks })
            }}
            onBlur={() => setWeeksBlurred(true)}
          />
          <span id="fertilize-weeks-unit">weeks</span>
        </div>
        {/* Always rendered (empty when valid) as a polite live region, so an error that
            appears while typing is announced. Also tied to the field by aria-describedby, so
            it is read with the field; a screen reader may read it twice, the lesser issue. */}
        <p
          id="fertilize-weeks-error"
          aria-live="polite"
          className={weeksInvalid ? 'field-error' : 'field-error-empty'}
        >
          {weeksInvalid ? FERTILIZE_WEEKS_ERROR : ''}
        </p>
        <p id="fertilize-hint" className="hint">
          Liquid feed, from your last spring frost until 6 weeks before your first fall frost
          (or August 31).
        </p>
      </fieldset>
    </section>
  )
}
