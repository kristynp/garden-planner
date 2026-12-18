import {
  formatRange,
  groupHydroPlantsByUnit,
  HYDRO_PLANTS,
  HYDRO_GROUP_CAPTIONS,
  ppmRange,
  type HydroPlant,
  type HydroPlantGroup,
} from '../lib/hydroPlants'
import {
  addEntry,
  addHydroUnit,
  clearUnit,
  editHydroUnit,
  removeEntry,
  removeHydroUnit,
  setEntryNotes,
  setGeneralNotes,
  setSlot,
  slotsHoldingEntry,
  type HydroponicsState,
} from '../lib/hydroponics'
import { plantHealthHash } from '../lib/pages'
import { HydroUnits } from './HydroUnits'
import { HydroponicsNotes } from './HydroponicsNotes'

const ROUTINE_CARE: readonly string[] = [
  'Check the water level every day or two, and top off with plain water.',
  'Check EC and pH every few days.',
  'Change the nutrient solution every 2 to 3 weeks.',
  'Clean the reservoir and pump between crops.',
]

type Props = {
  hydroponics: HydroponicsState
  /** Applies a change to the saved hydroponics state. */
  onChange: (update: (hydroponics: HydroponicsState) => HydroponicsState) => void
  /** True when the last save to browser storage failed. */
  saveFailed: boolean
}

/**
 * The Hydroponics page: the user's units and what grows in each slot, Hydroponics notes
 * (general notes and a list of plants), a nutrient guide (EC, PPM and pH for each
 * plant, one table per nutrient group), a short routine-care list, and a link to the hydroponic
 * problems (on the Plant health page's Hydroponics view).
 */
export function HydroponicsPage({ hydroponics, onChange, saveFailed }: Props) {
  const groups = groupHydroPlantsByUnit(HYDRO_PLANTS)

  function handleAdd(name: string): { error?: string; name?: string } {
    const result = addEntry(hydroponics, name)
    if (!result.ok) return { error: result.error }
    // Re-run on the latest state, which can't contain the name unless this add went in.
    onChange((h) => {
      const latest = addEntry(h, name)
      return latest.ok ? latest.state : h
    })
    return { name: result.entry.name }
  }

  return (
    <>
      <HydroUnits
        hydroponics={hydroponics}
        onSlotChange={(unit, index, slot) => onChange((h) => setSlot(h, unit, index, slot))}
        onClearUnit={(unit) => onChange((h) => clearUnit(h, unit))}
        onAddUnit={(settings) => {
          // The id the unit gets now; re-run on the latest state when saving.
          const { unit } = addHydroUnit(hydroponics, settings)
          onChange((h) => addHydroUnit(h, settings).state)
          return unit.id
        }}
        onEditUnit={(unit, settings) => onChange((h) => editHydroUnit(h, unit, settings))}
        onRemoveUnit={(unit) => onChange((h) => removeHydroUnit(h, unit))}
      />
      <HydroponicsNotes
        generalNotes={hydroponics.notes}
        onGeneralNotesChange={(notes) => onChange((h) => setGeneralNotes(h, notes))}
        plants={hydroponics.plants}
        onAdd={handleAdd}
        onNotesChange={(id, notes) => onChange((h) => setEntryNotes(h, id, notes))}
        onRemove={(id) => onChange((h) => removeEntry(h, id))}
        slotsHolding={(id) => slotsHoldingEntry(hydroponics, id)}
        saveFailed={saveFailed}
      />

      <section className="card hydro-section" aria-labelledby="hydro-nutrients-heading">
        <h3 id="hydro-nutrients-heading">Nutrient guide</h3>
        <p>
          Starting points for nutrient strength and pH. Plants vary, so adjust based on how they
          look.
        </p>
        {groups.map((group) => (
          <NutrientTable key={group.unit} group={group} />
        ))}
        <p className="hint">Seedlings and young plants do best at the low end of a range.</p>
      </section>

      <section className="card hydro-section" aria-labelledby="hydro-care-heading">
        <h3 id="hydro-care-heading">Routine care</h3>
        <ul className="hydro-care">
          {ROUTINE_CARE.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <p className="page-link">
        See <a href={plantHealthHash('hydroponics')}>hydroponic problems on the Plant health page</a>.
      </p>
    </>
  )
}

/** The value columns after Plant: header text (also each cell's narrow-screen label) and value. */
const VALUE_COLUMNS: readonly { label: string; value: (plant: HydroPlant) => string }[] = [
  { label: 'EC (mS/cm)', value: (p) => formatRange(p.ec, 1) },
  { label: 'PPM (500 scale)', value: (p) => formatRange(ppmRange(p.ec, 500), 0) },
  { label: 'PPM (700 scale)', value: (p) => formatRange(ppmRange(p.ec, 700), 0) },
  { label: 'pH', value: (p) => formatRange(p.ph, 1) },
]

/**
 * One unit's plants as a table. On narrow screens CSS stacks each row into the plant name
 * and label/value lines (labels from data-label), so nothing scrolls sideways. Changing the
 * display of table parts makes some browsers (Safari) drop the table semantics, so each
 * part also has its table role spelled out, which keeps them.
 */
function NutrientTable({ group }: { group: HydroPlantGroup }) {
  return (
    <table className="nutrient-table" role="table">
      <caption>{HYDRO_GROUP_CAPTIONS[group.unit]}</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">
            Plant
          </th>
          {VALUE_COLUMNS.map((column) => (
            <th key={column.label} scope="col" role="columnheader">
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {group.plants.map((plant) => (
          <tr key={plant.id} role="row">
            <th scope="row" role="rowheader">
              {plant.name}
            </th>
            {VALUE_COLUMNS.map((column) => (
              <td key={column.label} role="cell" data-label={column.label}>
                {column.value(plant)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
