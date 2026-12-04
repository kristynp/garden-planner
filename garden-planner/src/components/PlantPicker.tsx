import { PLANTS } from '../lib/plants'

type Props = {
  selectedPlantIds: readonly string[]
  onToggle: (id: string, checked: boolean) => void
  onSelectAll: () => void
  onClear: () => void
}

export function PlantPicker({ selectedPlantIds, onToggle, onSelectAll, onClear }: Props) {
  const selected = new Set(selectedPlantIds)
  return (
    <section className="card" aria-labelledby="plants-heading">
      <h2 id="plants-heading">Plants</h2>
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
            const notesId = `${inputId}-notes`
            return (
              <li key={plant.id}>
                <input
                  id={inputId}
                  type="checkbox"
                  checked={selected.has(plant.id)}
                  aria-describedby={plant.notes ? notesId : undefined}
                  onChange={(e) => onToggle(plant.id, e.target.checked)}
                />
                <div>
                  <label htmlFor={inputId}>{plant.name}</label>
                  {plant.notes && (
                    <p id={notesId} className="plant-notes">
                      {plant.notes}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </fieldset>
    </section>
  )
}
