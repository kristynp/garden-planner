import { useEffect, useRef, useState } from 'react'
import { customEntries, type HydroponicsState } from '../lib/hydroponics'
import {
  checkUnitFields,
  clearedUnitMessage,
  mismatchAnnouncement,
  unitToggleId,
  type GrowUnit,
  type Slot,
  type UnitFields,
  type UnitSettings,
} from '../lib/hydroUnits'
import { HydroUnitCard } from './HydroUnitCard'
import { HydroUnitForm } from './HydroUnitForm'

type Props = {
  hydroponics: HydroponicsState
  onSlotChange: (unitId: string, index: number, slot: Slot) => void
  /** Empties every slot of a unit. */
  onClearUnit: (unitId: string) => void
  /** Adds a unit (settings already checked); returns its id. */
  onAddUnit: (settings: UnitSettings) => string
  onEditUnit: (unitId: string, settings: UnitSettings) => void
  onRemoveUnit: (unitId: string) => void
}

/** Delay before setting the message, so the same message twice in a row is read again. */
const ANNOUNCE_DELAY_MS = 100

const HEADING_ID = 'hydro-units-heading'
const ADD_BUTTON_ID = 'hydro-add-unit-button'
const ADD_FORM_ID = 'hydro-add-unit'

const NEW_UNIT_FIELDS: UnitFields = { name: '', nutrient: 'any', levels: '', slotsPerLevel: '' }

/**
 * "My units": each of the user's units (see HydroUnitCard), then a way to add one. With no
 * units, a short sentence and the add form; once there's a unit, the form sits behind an
 * "Add a unit" disclosure button, to keep the page quiet.
 *
 * One polite live region reads out short lines: a plant first going into a unit of the
 * other nutrient strength (see mismatchAnnouncement), and units added, saved, cleared or
 * removed. Other slot changes say nothing beyond the menu's own new value. The full notes
 * under each unit are not live, so they're never re-read as they grow.
 *
 * Focus: after adding or saving a unit it goes to that unit's toggle; after removing one, to
 * the next unit's toggle (or the previous one's, or the section heading when none are left).
 */
export function HydroUnits({
  hydroponics,
  onSlotChange,
  onClearUnit,
  onAddUnit,
  onEditUnit,
  onRemoveUnit,
}: Props) {
  const units = hydroponics.units
  const ownPlants = customEntries(hydroponics.plants)
  const [message, setMessage] = useState('')
  const [adding, setAdding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // An element id to focus once the next render is on screen.
  const focusNext = useRef<string | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    const id = focusNext.current
    if (id === undefined) return
    const element = document.getElementById(id)
    if (element === null) return
    focusNext.current = undefined
    element.focus()
  })

  function announce(text: string) {
    // Clear first, then set, so the same line twice in a row is announced again.
    setMessage('')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(text), ANNOUNCE_DELAY_MS)
  }

  function handleSlotChange(unit: GrowUnit, index: number, slot: Slot) {
    const announcement = mismatchAnnouncement(unit, index, slot)
    onSlotChange(unit.id, index, slot)
    if (announcement !== undefined) announce(announcement)
  }

  function handleAdd(settings: UnitSettings) {
    const id = onAddUnit(settings)
    setAdding(false)
    focusNext.current = unitToggleId(id)
    announce(`Added ${settings.name}.`)
  }

  function handleRemove(unit: GrowUnit) {
    const index = units.findIndex((u) => u.id === unit.id)
    const neighbour = units[index + 1] ?? units[index - 1]
    onRemoveUnit(unit.id)
    focusNext.current = neighbour === undefined ? HEADING_ID : unitToggleId(neighbour.id)
    announce(`Removed ${unit.name}.`)
  }

  const addForm = (
    <HydroUnitForm
      idPrefix="hydro-new-unit"
      initial={NEW_UNIT_FIELDS}
      submitLabel="Add"
      submitHidden="unit"
      check={(fields) => checkUnitFields(units, fields)}
      onSubmit={handleAdd}
      onCancel={
        units.length === 0
          ? undefined
          : () => {
              setAdding(false)
              focusNext.current = ADD_BUTTON_ID
            }
      }
    />
  )

  return (
    <section className="card" aria-labelledby={HEADING_ID}>
      {/* tabIndex -1: focused by script when the last unit is removed. */}
      <h3 id={HEADING_ID} tabIndex={-1}>
        My units
      </h3>
      {units.length === 0 ? (
        <>
          <p className="hydro-units-empty">
            Set up your hydroponic units to plan what grows in each slot.
          </p>
          <div id={ADD_FORM_ID}>{addForm}</div>
        </>
      ) : (
        <>
          {units.map((unit) => (
            <HydroUnitCard
              key={unit.id}
              unit={unit}
              ownPlants={ownPlants}
              onSlotChange={(index, slot) => handleSlotChange(unit, index, slot)}
              onClear={() => {
                onClearUnit(unit.id)
                announce(clearedUnitMessage(unit.name))
              }}
              checkEdit={(fields) => checkUnitFields(units, fields, unit.id)}
              onEdit={(settings) => {
                onEditUnit(unit.id, settings)
                announce(`Saved ${settings.name}.`)
              }}
              onRemove={() => handleRemove(unit)}
            />
          ))}
          <div className="hydro-add-unit">
            <button
              id={ADD_BUTTON_ID}
              type="button"
              className="hydro-unit-action hydro-add-unit-toggle"
              aria-expanded={adding}
              aria-controls={ADD_FORM_ID}
              onClick={() => setAdding((a) => !a)}
            >
              <span className="hydro-unit-icon" aria-hidden="true">
                {adding ? '▾' : '▸'}
              </span>
              Add a unit
            </button>
            <div id={ADD_FORM_ID} hidden={!adding}>
              {adding && addForm}
            </div>
          </div>
        </>
      )}
      <p className="visually-hidden" aria-live="polite" data-testid="hydro-units-message">
        {message}
      </p>
    </section>
  )
}
