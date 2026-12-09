import { hasFallCrop, PLANTS, type Plant } from '../lib/plants'

const FALL_CROP_HINT_ID = 'fall-crop-hint'

type Props = {
  selectedPlantIds: readonly string[]
  /** Plants the user also wants a fall crop of. */
  fallCropPlantIds: readonly string[]
  onToggle: (id: string, checked: boolean) => void
  onFallCropToggle: (id: string, checked: boolean) => void
  onSelectAll: () => void
  onClear: () => void
}

/**
 * The plant checkboxes. A selected plant that can grow a fall crop also gets an "Also plant
 * a fall crop" checkbox under its name. Its visible label is the same for every plant, so a
 * visually hidden "for Lettuce" makes each accessible name unique and says which plant it
 * belongs to (a fieldset per plant would add a legend and border to every grid cell).
 */
export function PlantPicker({
  selectedPlantIds,
  fallCropPlantIds,
  onToggle,
  onFallCropToggle,
  onSelectAll,
  onClear,
}: Props) {
  const selected = new Set(selectedPlantIds)
  const fallCrops = new Set(fallCropPlantIds)
  const canOfferFallCrop = (plant: Plant) => selected.has(plant.id) && hasFallCrop(plant)
  // The hint describes the fall crop checkboxes, so it is shown only alongside them.
  const showFallCropHint = PLANTS.some(canOfferFallCrop)
  return (
    <section className="card" aria-labelledby="plants-heading">
      <h3 id="plants-heading">Plants</h3>
      <fieldset>
        <legend>Choose what you're growing</legend>
        <div className="button-row">
          <button type="button" onClick={onSelectAll}>
            Select all
          </button>
          <button type="button" onClick={onClear}>
            Clear
          </button>
        </div>
        <ul className="plant-list">
          {PLANTS.map((plant) => {
            const inputId = `plant-${plant.id}`
            const fallCropId = `fall-crop-${plant.id}`
            const isSelected = selected.has(plant.id)
            return (
              <li key={plant.id}>
                <div className="plant-option">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => onToggle(plant.id, e.target.checked)}
                  />
                  <label htmlFor={inputId}>{plant.name}</label>
                </div>
                {canOfferFallCrop(plant) && (
                  <div className="plant-option fall-crop-option">
                    <input
                      id={fallCropId}
                      type="checkbox"
                      checked={fallCrops.has(plant.id)}
                      aria-describedby={FALL_CROP_HINT_ID}
                      onChange={(e) => onFallCropToggle(plant.id, e.target.checked)}
                    />
                    <label htmlFor={fallCropId}>
                      Also plant a fall crop{' '}
                      <span className="visually-hidden">for {plant.name}</span>
                    </label>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {showFallCropHint && (
          <p id={FALL_CROP_HINT_ID} className="hint">
            A fall crop's dates count back from your first fall frost.
          </p>
        )}
      </fieldset>
    </section>
  )
}
