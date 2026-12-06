import type { StoredSettings } from '../lib/storage'

const ALMANAC_FROST_DATES_URL = 'https://www.almanac.com/gardening/frostdates'

type Props = {
  settings: StoredSettings
  onLastFrostChange: (value: string) => void
  onFirstFrostChange: (value: string) => void
}

export function SettingsForm({ settings, onLastFrostChange, onFirstFrostChange }: Props) {
  const { lastFrost, firstFrost } = settings
  return (
    <section className="card" aria-labelledby="settings-heading">
      <h3 id="settings-heading">Frost dates</h3>
      <p className="hint">
        Look up your average frost dates by ZIP code at the{' '}
        <a href={ALMANAC_FROST_DATES_URL} target="_blank" rel="noopener noreferrer">
          Farmer's Almanac frost date lookup (opens in a new tab)
        </a>
        , then enter them here. Your plan uses these dates exactly as you enter them.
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
      </div>
    </section>
  )
}
