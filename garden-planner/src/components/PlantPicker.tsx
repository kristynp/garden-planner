import { PLANTS, type Plant } from '../lib/plants'
import { PlantPhoto } from './PlantPhoto'
import {
  fallOption,
  isChosen,
  springOption,
  type PlantSelection,
  type SelectionList,
} from '../lib/plantSelection'

const HEADING_ID = 'plants-heading'
const SPRING_COL_ID = 'plants-spring-col'
const FALL_COL_ID = 'plants-fall-col'

type Props = PlantSelection & {
  /** A season's checkbox for a plant changed; `list` is the stored list it maps to. */
  onToggle: (list: SelectionList, id: string, checked: boolean) => void
  onSelectAll: () => void
  onClear: () => void
}

type Season = {
  name: string
  headerId: string
  option: (plant: Plant) => SelectionList | undefined
}

const SEASONS: readonly Season[] = [
  { name: 'Spring', headerId: SPRING_COL_ID, option: springOption },
  { name: 'Fall', headerId: FALL_COL_ID, option: fallOption },
]

/**
 * The plants as a table: one row per plant, with a Spring and a Fall checkbox (see
 * lib/plantSelection for what each maps to). Like the Done column in TaskTable, each
 * checkbox is named by its column header plus its row's plant ("Spring Lettuce"), so the
 * visible headers are the labels and every name is unique. A season the plant has no
 * planting for is left visually blank, with "No spring planting" for screen readers, so
 * a missing checkbox isn't mistaken for a broken one. Each name has a small decorative
 * photo beside it (see PlantPhoto).
 */
export function PlantPicker({
  selectedPlantIds,
  fallCropPlantIds,
  onToggle,
  onSelectAll,
  onClear,
}: Props) {
  const selection = { selectedPlantIds, fallCropPlantIds }
  return (
    // Not a named region: the table carries the "Plants" name, so it isn't announced twice.
    <section className="card">
      <h3 id={HEADING_ID}>Plants</h3>
      <div className="button-row">
        <button type="button" onClick={onSelectAll}>
          Select all
        </button>
        <button type="button" onClick={onClear}>
          Clear
        </button>
      </div>
      <table className="plant-table" aria-labelledby={HEADING_ID}>
        <thead>
          <tr>
            <th scope="col">Plant</th>
            {SEASONS.map((season) => (
              <th key={season.name} scope="col" id={season.headerId} className="season-col">
                {season.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLANTS.map((plant) => {
            const nameId = `plant-name-${plant.id}`
            return (
              <tr key={plant.id}>
                <th scope="row">
                  <span className="plant-cell">
                    <PlantPhoto plantId={plant.id} />
                    {/* The checkboxes are labelled by this span, so it holds just the name. */}
                    <span id={nameId} className="plant-name">
                      {plant.name}
                    </span>
                  </span>
                </th>
                {SEASONS.map((season) => {
                  const list = season.option(plant)
                  return (
                    <td key={season.name} className="season-cell">
                      {list === undefined ? (
                        <span className="visually-hidden">
                          No {season.name.toLowerCase()} planting
                        </span>
                      ) : (
                        <input
                          type="checkbox"
                          aria-labelledby={`${season.headerId} ${nameId}`}
                          checked={isChosen(selection, list, plant.id)}
                          onChange={(e) => onToggle(list, plant.id, e.currentTarget.checked)}
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
