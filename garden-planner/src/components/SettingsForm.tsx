import { describeBufferedFirstFrost, describeBufferedLastFrost } from '../lib/format'
import type { StoredSettings } from '../lib/storage'

const ALMANAC_FROST_DATES_URL = 'https://www.almanac.com/gardening/frostdates'

type Props = {
  settings: StoredSettings
  bufferText: string
  bufferError: string | undefined
  onLastFrostChange: (value: string) => void
  onFirstFrostChange: (value: string) => void
  onBufferTextChange: (value: string) => void
}

export function SettingsForm({
  settings,
  bufferText,
  bufferError,
  onLastFrostChange,
  onFirstFrostChange,
  onBufferTextChange,
}: Props) {
  const { lastFrost, firstFrost, safetyBufferDays } = settings
  return (
    <section className="card" aria-labelledby="settings-heading">
      <h3 id="settings-heading">Frost dates</h3>
      <p className="hint">
        Look up your average frost dates by ZIP code at the{' '}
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
            onChange={(e) => onFirstFrostChange(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="safety-buffer">Safety buffer (days)</label>
          <input
            id="safety-buffer"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={bufferText}
            aria-invalid={bufferError ? true : undefined}
            aria-describedby={
              bufferError ? 'safety-buffer-help safety-buffer-error' : 'safety-buffer-help'
            }
            onChange={(e) => onBufferTextChange(e.target.value)}
          />
          {bufferError && (
            <p id="safety-buffer-error" className="field-error">
              {bufferError}
            </p>
          )}
        </div>
      </div>

      <p id="safety-buffer-help" className="hint">
        Frost dates are averages, so a frost can still come later in spring or earlier in fall.
        The safety buffer adds margin toward the cold side: it moves your last spring frost later
        and your first fall frost earlier.
      </p>

      {!bufferError && (lastFrost || firstFrost) && (
        <ul className="buffered-dates">
          {lastFrost && <li>{describeBufferedLastFrost(lastFrost, safetyBufferDays)}</li>}
          {firstFrost && <li>{describeBufferedFirstFrost(firstFrost, safetyBufferDays)}</li>}
        </ul>
      )}
    </section>
  )
}
