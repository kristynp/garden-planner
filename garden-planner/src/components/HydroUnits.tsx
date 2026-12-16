import { useEffect, useRef, useState } from 'react'
import { HYDRO_PLANTS, HYDRO_UNIT_NAMES, HYDRO_UNITS, type HydroUnit } from '../lib/hydroPlants'
import {
  customEntries,
  levelsTopDown,
  mismatchAnnouncement,
  plantedCount,
  plantedCountText,
  slotFromValue,
  slotIndex,
  slotNumbers,
  slotValue,
  unitMismatchNotes,
  type HydroponicsState,
  type HydroPlantEntry,
  type Slot,
} from '../lib/hydroponics'

/** Catalog plants for the slot menus, alphabetical regardless of unit. */
const CATALOG_OPTIONS = [...HYDRO_PLANTS].sort((a, b) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
)

type Props = {
  hydroponics: HydroponicsState
  onSlotChange: (unit: HydroUnit, index: number, slot: Slot) => void
}

/** Delay before setting the message, so the same message twice in a row is read again. */
const ANNOUNCE_DELAY_MS = 100

/**
 * "My units": a diagram of each unit's levels and slots, with what grows in each slot.
 * When a plant first goes into the other unit than its guide unit, one short line is read
 * out politely (see mismatchAnnouncement); other slot changes say nothing beyond the
 * menu's own new value. The full notes under each diagram are not live, so they're never
 * re-read as they grow.
 */
export function HydroUnits({ hydroponics, onSlotChange }: Props) {
  const ownPlants = customEntries(hydroponics.plants)
  const [message, setMessage] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  function announce(text: string) {
    // Clear first, then set, so the same line twice in a row is announced again.
    setMessage('')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(text), ANNOUNCE_DELAY_MS)
  }

  function handleSlotChange(unit: HydroUnit, index: number, slot: Slot) {
    const announcement = mismatchAnnouncement(unit, hydroponics.units[unit], index, slot)
    onSlotChange(unit, index, slot)
    if (announcement !== undefined) announce(announcement)
  }

  return (
    <section className="card" aria-labelledby="hydro-units-heading">
      <h3 id="hydro-units-heading">My units</h3>
      {HYDRO_UNITS.map((unit) => (
        <UnitDiagram
          key={unit}
          unit={unit}
          slots={hydroponics.units[unit]}
          ownPlants={ownPlants}
          onSlotChange={(index, slot) => handleSlotChange(unit, index, slot)}
        />
      ))}
      <p className="visually-hidden" aria-live="polite" data-testid="hydro-units-message">
        {message}
      </p>
    </section>
  )
}

type UnitDiagramProps = {
  unit: HydroUnit
  slots: readonly Slot[]
  ownPlants: readonly HydroPlantEntry[]
  onSlotChange: (index: number, slot: Slot) => void
}

/**
 * One unit, top level first. Each level is a fieldset of six slot menus. Each menu is named
 * by the unit heading, the level legend and its own visible label ("Low nutrient unit
 * Level 6 Slot 1"), so it makes sense out of context, such as in a screen reader's list of
 * form fields.
 */
function UnitDiagram({ unit, slots, ownPlants, onSlotChange }: UnitDiagramProps) {
  const headingId = `hydro-unit-${unit}`
  const notes = unitMismatchNotes(unit, slots)
  const planted = plantedCount(slots)
  return (
    <div className="hydro-unit">
      <h4 id={headingId}>{HYDRO_UNIT_NAMES[unit]}</h4>
      {levelsTopDown().map((level) => {
        const legendId = `${headingId}-level-${level}`
        return (
          <fieldset key={level} className="hydro-level">
            <legend id={legendId}>Level {level}</legend>
            <div className="hydro-slots">
              {slotNumbers().map((slot) => {
                const index = slotIndex(level, slot)
                const id = `${headingId}-slot-${index}`
                return (
                  <div key={slot} className="hydro-slot">
                    <label id={`${id}-label`} htmlFor={id}>
                      Slot {slot}
                    </label>
                    <select
                      id={id}
                      aria-labelledby={`${headingId} ${legendId} ${id}-label`}
                      value={slotValue(slots[index] ?? null)}
                      onChange={(e) => onSlotChange(index, slotFromValue(e.target.value))}
                    >
                      <SlotOptions ownPlants={ownPlants} />
                    </select>
                  </div>
                )
              })}
            </div>
          </fieldset>
        )
      })}
      <p className="hint hydro-count">{plantedCountText(planted)}</p>
      {notes.length > 0 && (
        <ul className="hydro-unit-notes">
          {notes.map((note) => (
            <li key={note.plantId}>{note.text}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Empty", the catalog plants, then the user's own plants. */
function SlotOptions({ ownPlants }: { ownPlants: readonly HydroPlantEntry[] }) {
  return (
    <>
      <option value="">Empty</option>
      {CATALOG_OPTIONS.map((plant) => (
        <option key={plant.id} value={slotValue({ kind: 'catalog', id: plant.id })}>
          {plant.name}
        </option>
      ))}
      {ownPlants.length > 0 && (
        <optgroup label="My plants">
          {ownPlants.map((entry) => (
            <option key={entry.id} value={slotValue({ kind: 'entry', id: entry.id })}>
              {entry.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}
