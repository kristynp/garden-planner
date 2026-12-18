import { useEffect, useRef, useState } from 'react'
import { HYDRO_PLANTS } from '../lib/hydroPlants'
import { slotFromValue, slotValue, type HydroPlantEntry } from '../lib/hydroponics'
import {
  clearUnitQuestion,
  droppedByResize,
  droppedSlotsQuestion,
  levelsTopDown,
  plantedCount,
  plantedCountText,
  removeUnitQuestion,
  slotIndex,
  slotNumbers,
  unitFieldsOf,
  unitMismatchNotes,
  unitToggleId,
  usesColumnLabels,
  type GrowUnit,
  type Slot,
  type UnitFields,
  type UnitFieldsResult,
  type UnitSettings,
} from '../lib/hydroUnits'
import { HydroUnitForm } from './HydroUnitForm'

/** Catalog plants for the slot menus, alphabetical regardless of unit. */
const CATALOG_OPTIONS = [...HYDRO_PLANTS].sort((a, b) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
)

type Props = {
  unit: GrowUnit
  ownPlants: readonly HydroPlantEntry[]
  onSlotChange: (index: number, slot: Slot) => void
  onClear: () => void
  /** Checks the edit form against the other units (see checkUnitFields). */
  checkEdit: (fields: UnitFields) => UnitFieldsResult
  onEdit: (settings: UnitSettings) => void
  onRemove: () => void
}

/** What's open under the header: nothing, the edit form, or a confirmation. */
type Mode = 'none' | 'edit' | 'clear' | 'remove'

/**
 * Where focus goes after the next render: a header button, the edit form's first field, or
 * the open confirmation's question.
 */
type FocusTarget = 'toggle' | 'edit' | 'clear' | 'remove' | 'editField' | 'question'

/**
 * One unit, top level first. Each level is a fieldset of slot menus. Each menu is named by
 * the unit name, the level legend and its own label ("Low nutrient unit Level 6 Slot 1"), so
 * it makes sense out of context, such as in a screen reader's list of form fields.
 *
 * Narrow, each level is its legend over three-a-row menus, each with its visible "Slot N"
 * label. From 40rem, a unit with up to 6 slots per level shows each level as one line
 * (legend at the start, then the menus) under a single row of "Slot 1 …" column labels; the
 * per-menu labels are then visually hidden, still naming the menus. That column row repeats
 * the hidden labels, so it's aria-hidden. A wider unit keeps the wrapped layout, with a label
 * on every menu, so nothing gets too narrow or scrolls sideways.
 *
 * The unit name in the heading is a disclosure button that hides or shows the levels and
 * notes; it's open on every visit (not saved). The planted count and the Edit, Clear unit
 * and Remove buttons sit in the header, so they stay available while the unit is collapsed.
 *
 * Edit opens the unit form under the header. If the new size would leave out planted
 * slots, it says how many and asks before saving. Clear unit and Remove ask first, inline
 * (the same pattern as a plant's Remove), with focus on the question. Clear unit is left out
 * while the unit is empty.
 */
export function HydroUnitCard({
  unit,
  ownPlants,
  onSlotChange,
  onClear,
  checkEdit,
  onEdit,
  onRemove,
}: Props) {
  const baseId = `hydro-unit-${unit.id}`
  const nameId = `${baseId}-name`
  const bodyId = `${baseId}-body`
  const notes = unitMismatchNotes(unit)
  const planted = plantedCount(unit.slots)
  const columns = usesColumnLabels(unit)
  const [open, setOpen] = useState(true)
  const [mode, setMode] = useState<Mode>('none')
  // Settings waiting for "Yes, save" because they'd empty planted slots.
  const [pending, setPending] = useState<{ settings: UnitSettings; dropped: number }>()
  const refs = {
    toggle: useRef<HTMLButtonElement>(null),
    edit: useRef<HTMLButtonElement>(null),
    clear: useRef<HTMLButtonElement>(null),
    remove: useRef<HTMLButtonElement>(null),
  }
  const questionRef = useRef<HTMLParagraphElement>(null)
  const focusAfter = useRef<FocusTarget | undefined>(undefined)

  // After each render, move focus if something asked for it: to a confirmation's question
  // when it appears, so it's read out, or back to a button or field when something closes.
  // A header button that's gone (Clear unit, once the unit is empty) falls back to the toggle.
  useEffect(() => {
    const target = focusAfter.current
    focusAfter.current = undefined
    if (target === undefined) return
    if (target === 'question') questionRef.current?.focus()
    else if (target === 'editField') document.getElementById(`${baseId}-edit-name`)?.focus()
    else (refs[target].current ?? refs.toggle.current)?.focus()
  })

  function openConfirm(next: 'clear' | 'remove') {
    if (mode === next) {
      // Already open: nothing re-renders, so focus the question now.
      questionRef.current?.focus()
      return
    }
    focusAfter.current = 'question'
    setPending(undefined)
    setMode(next)
  }

  function close(target: FocusTarget) {
    focusAfter.current = target
    setPending(undefined)
    setMode('none')
  }

  function save(settings: UnitSettings) {
    onEdit(settings)
    close('toggle')
  }

  /**
   * "Yes, save": counts again first, since slots may have been planted or emptied while the
   * question was open. A different count asks again with the new number (focus back on the
   * question, so it's read); none to lose any more saves straight away.
   */
  function confirmSave(asked: { settings: UnitSettings; dropped: number }) {
    const dropped = droppedByResize(unit, asked.settings)
    if (dropped === 0 || dropped === asked.dropped) {
      save(asked.settings)
      return
    }
    focusAfter.current = 'question'
    setPending({ settings: asked.settings, dropped })
  }

  function handleEditSubmit(settings: UnitSettings) {
    const dropped = droppedByResize(unit, settings)
    if (dropped > 0) {
      focusAfter.current = 'question'
      setPending({ settings, dropped })
    } else save(settings)
  }

  return (
    <div className={columns ? 'hydro-unit' : 'hydro-unit hydro-unit-wrap'}>
      <div className="hydro-unit-header">
        <h4 id={baseId}>
          <button
            ref={refs.toggle}
            id={unitToggleId(unit.id)}
            type="button"
            className="hydro-unit-toggle"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="hydro-unit-icon" aria-hidden="true">
              {open ? '▾' : '▸'}
            </span>
            <span id={nameId}>{unit.name}</span>
          </button>
        </h4>
        <p className="hint hydro-count">{plantedCountText(unit)}</p>
        <div className="hydro-unit-actions">
          <button
            ref={refs.edit}
            type="button"
            className="hydro-unit-action"
            onClick={() => {
              // Opens the form with focus on its first field (or returns there).
              if (mode === 'edit' && pending === undefined) {
                // Already open: nothing re-renders, so focus the field now.
                document.getElementById(`${baseId}-edit-name`)?.focus()
                return
              }
              focusAfter.current = 'editField'
              setPending(undefined)
              setMode('edit')
            }}
          >
            Edit{' '}<span className="visually-hidden">{unit.name}</span>
          </button>
          {/* Only offered when something is planted, so it never does nothing. */}
          {planted > 0 && (
            <button
              ref={refs.clear}
              type="button"
              className="hydro-unit-action"
              onClick={() => openConfirm('clear')}
            >
              Clear unit<span className="visually-hidden">: {unit.name}</span>
            </button>
          )}
          <button
            ref={refs.remove}
            type="button"
            className="hydro-unit-action"
            onClick={() => openConfirm('remove')}
          >
            Remove{' '}<span className="visually-hidden">{unit.name}</span>
          </button>
        </div>
      </div>

      {mode === 'edit' && (
        <div className="hydro-unit-edit">
          <HydroUnitForm
            idPrefix={`${baseId}-edit`}
            initial={unitFieldsOf(unit)}
            submitLabel="Save"
            submitHidden={unit.name}
            check={checkEdit}
            onSubmit={handleEditSubmit}
            onFieldChange={() => setPending(undefined)}
            onCancel={() => close('edit')}
          />
          {pending !== undefined && (
            <div className="restore-confirm hydro-unit-confirm">
              <p ref={questionRef} tabIndex={-1} className="restore-confirm-message">
                {droppedSlotsQuestion(pending.dropped)}
              </p>
              <div className="button-row">
                <button type="button" onClick={() => confirmSave(pending)}>
                  Yes, save{' '}<span className="visually-hidden">{unit.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    focusAfter.current = 'editField'
                    setPending(undefined)
                  }}
                >
                  {/* Not "Cancel": the form's own Cancel is right above. */}
                  Keep editing
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'clear' && planted > 0 && (
        <div className="restore-confirm hydro-unit-confirm">
          <p ref={questionRef} tabIndex={-1} className="restore-confirm-message">
            {clearUnitQuestion(unit)}
          </p>
          <div className="button-row">
            <button
              type="button"
              onClick={() => {
                close('toggle')
                onClear()
              }}
            >
              Yes, clear{' '}<span className="visually-hidden">{unit.name}</span>
            </button>
            <button type="button" onClick={() => close('clear')}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === 'remove' && (
        <div className="restore-confirm hydro-unit-confirm">
          <p ref={questionRef} tabIndex={-1} className="restore-confirm-message">
            {removeUnitQuestion(unit)}
          </p>
          <div className="button-row">
            {/* The parent moves focus once the unit is gone. */}
            <button type="button" onClick={onRemove}>
              Yes, remove{' '}<span className="visually-hidden">{unit.name}</span>
            </button>
            <button type="button" onClick={() => close('remove')}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <div id={bodyId} className="hydro-unit-body" hidden={!open}>
        {columns && (
          <div className="hydro-columns" aria-hidden="true">
            {slotNumbers(unit).map((slot) => (
              <span key={slot}>Slot {slot}</span>
            ))}
          </div>
        )}
        {levelsTopDown(unit).map((level) => {
          const legendId = `${baseId}-level-${level}`
          return (
            <fieldset key={level} className="hydro-level">
              <legend id={legendId}>Level {level}</legend>
              <div className="hydro-slots">
                {slotNumbers(unit).map((slot) => {
                  const index = slotIndex(unit, level, slot)
                  const id = `${baseId}-slot-${index}`
                  return (
                    <div key={slot} className="hydro-slot">
                      <label id={`${id}-label`} htmlFor={id}>
                        Slot {slot}
                      </label>
                      <select
                        id={id}
                        aria-labelledby={`${nameId} ${legendId} ${id}-label`}
                        value={slotValue(unit.slots[index] ?? null)}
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
        {notes.length > 0 && (
          <ul className="hydro-unit-notes">
            {notes.map((note) => (
              <li key={note.plantId}>{note.text}</li>
            ))}
          </ul>
        )}
      </div>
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
