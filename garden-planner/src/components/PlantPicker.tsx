import { useEffect, useRef, useState } from 'react'
import { findPlant, isCustomPlant } from '../lib/catalog'
import {
  checkCustomPlantFields,
  customPlantFieldsOf,
  deletePlantQuestion,
  emptyCustomPlantFields,
  type CustomPlantSettings,
} from '../lib/customPlants'
import type { Plant } from '../lib/plants'
import {
  fallOption,
  isChosen,
  springOption,
  type PlantSelection,
  type SelectionList,
} from '../lib/plantSelection'
import { BreakableName } from './BreakableName'
import { CustomPlantForm } from './CustomPlantForm'
import { usePlantCatalog } from './plantCatalogContext'
import { PlantPhoto } from './PlantPhoto'

const HEADING_ID = 'plants-heading'
const SPRING_COL_ID = 'plants-spring-col'
const FALL_COL_ID = 'plants-fall-col'
const ADD_BUTTON_ID = 'custom-plant-add-button'
const FORM_AREA_ID = 'custom-plant-form-area'

/** Delay before setting the message, so the same message twice in a row is read again. */
const ANNOUNCE_DELAY_MS = 100

type Props = PlantSelection & {
  /** A season's checkbox for a plant changed; `list` is the stored list it maps to. */
  onToggle: (list: SelectionList, id: string, checked: boolean) => void
  onSelectAll: () => void
  onClear: () => void
  /** Adds one of the user's own plants (settings already checked); returns its id. */
  onAddPlant: (settings: CustomPlantSettings) => string
  onEditPlant: (id: string, settings: CustomPlantSettings) => void
  /** Deletes one of the user's own plants, with its choices, done tasks and notes. */
  onDeletePlant: (id: string) => void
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

function checkboxId(season: Season, plantId: string): string {
  return `plant-${season.name.toLowerCase()}-${plantId}`
}

const editButtonId = (plantId: string) => `custom-plant-edit-${plantId}`
const deleteButtonId = (plantId: string) => `custom-plant-delete-${plantId}`
const QUESTION_ID = 'custom-plant-delete-question'

/** What the form area shows: nothing, the add form, or the edit form for a plant. */
type FormMode = { kind: 'closed' } | { kind: 'add' } | { kind: 'edit'; id: string }

/**
 * The plants as a table: one row per plant, with a Spring and a Fall checkbox (see
 * lib/plantSelection for what each maps to). Like the Done column in TaskTable, each
 * checkbox is named by its column header plus its row's plant ("Spring Lettuce"), so the
 * visible headers are the labels and every name is unique. A season the plant has no
 * planting for is left visually blank, with "No spring planting" for screen readers, so
 * a missing checkbox isn't mistaken for a broken one. Each name has a small decorative
 * photo beside it (see PlantPhoto). A long name may wrap after a "/" (see BreakableName),
 * so it never splits mid-word in the narrow name column at 320px.
 *
 * The user's own plants (see lib/customPlants) are listed alphabetically with the rest,
 * with a "Your plant" tag, the no-photo placeholder, and Edit and Delete buttons under the
 * name. Delete asks first, in the row. "Add your own plant" under the table opens the plant
 * form; Edit opens the same form there. One polite live region says what was added, saved
 * or deleted. Focus: after adding, to the new plant's first checkbox; after saving or
 * cancelling an edit, to its Edit button; after deleting, or cancelling the add form, to
 * the "Add your own plant" button.
 */
export function PlantPicker({
  selectedPlantIds,
  fallCropPlantIds,
  onToggle,
  onSelectAll,
  onClear,
  onAddPlant,
  onEditPlant,
  onDeletePlant,
}: Props) {
  const catalog = usePlantCatalog()
  const selection = { selectedPlantIds, fallCropPlantIds }
  const [form, setForm] = useState<FormMode>({ kind: 'closed' })
  const [confirmingId, setConfirmingId] = useState<string | undefined>(undefined)
  const [message, setMessage] = useState('')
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

  const editing = form.kind === 'edit' ? findPlant(catalog, form.id) : undefined

  function handleAdd(settings: CustomPlantSettings) {
    const id = onAddPlant(settings)
    setForm({ kind: 'closed' })
    // The new plant has a Spring or a Fall checkbox (every custom plant has a timing).
    const plant: Plant = { id, ...settings }
    const season = SEASONS.find((s) => s.option(plant) !== undefined) ?? SEASONS[0]
    focusNext.current = checkboxId(season, id)
    announce(`Added ${settings.name} to the plant list.`)
  }

  function handleEdit(id: string, settings: CustomPlantSettings) {
    onEditPlant(id, settings)
    setForm({ kind: 'closed' })
    focusNext.current = editButtonId(id)
    announce(`Saved ${settings.name}.`)
  }

  function handleDelete(plant: Plant) {
    onDeletePlant(plant.id)
    setConfirmingId(undefined)
    if (form.kind === 'edit' && form.id === plant.id) setForm({ kind: 'closed' })
    focusNext.current = ADD_BUTTON_ID
    announce(`Deleted ${plant.name}.`)
  }

  function openEdit(id: string) {
    setConfirmingId(undefined)
    if (form.kind === 'edit' && form.id === id) {
      // Already open: nothing re-renders, so focus its first field now.
      document.getElementById('custom-plant-edit-name')?.focus()
      return
    }
    setForm({ kind: 'edit', id })
  }

  function openConfirm(id: string) {
    if (confirmingId === id) {
      document.getElementById(QUESTION_ID)?.focus()
      return
    }
    focusNext.current = QUESTION_ID
    setConfirmingId(id)
  }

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
          {catalog.plants.map((plant) => {
            const nameId = `plant-name-${plant.id}`
            const custom = isCustomPlant(catalog, plant.id)
            return (
              <tr key={plant.id}>
                <th scope="row">
                  <span className="plant-cell">
                    <PlantPhoto plantId={plant.id} />
                    {custom ? (
                      <CustomPlantName
                        plant={plant}
                        nameId={nameId}
                        onEdit={() => openEdit(plant.id)}
                        onDelete={() => openConfirm(plant.id)}
                      />
                    ) : (
                      // The checkboxes are labelled by this span, so it holds just the name.
                      <span id={nameId} className="plant-name">
                        <BreakableName name={plant.name} />
                      </span>
                    )}
                  </span>
                  {custom && confirmingId === plant.id && (
                    <div className="restore-confirm custom-plant-confirm">
                      <p id={QUESTION_ID} tabIndex={-1} className="restore-confirm-message">
                        {deletePlantQuestion(plant.name)}
                      </p>
                      <div className="button-row">
                        <button type="button" onClick={() => handleDelete(plant)}>
                          Yes, delete <span className="visually-hidden">{plant.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            focusNext.current = deleteButtonId(plant.id)
                            setConfirmingId(undefined)
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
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
                          id={checkboxId(season, plant.id)}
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
      <div className="custom-plant-add">
        <button
          id={ADD_BUTTON_ID}
          type="button"
          className="custom-plant-add-toggle"
          aria-expanded={form.kind === 'add'}
          aria-controls={FORM_AREA_ID}
          onClick={() => {
            setConfirmingId(undefined)
            if (form.kind === 'add') setForm({ kind: 'closed' })
            else setForm({ kind: 'add' })
          }}
        >
          <span className="custom-plant-icon" aria-hidden="true">
            {form.kind === 'add' ? '▾' : '▸'}
          </span>
          Add your own plant
        </button>
        <div id={FORM_AREA_ID}>
          {form.kind === 'add' && (
            <CustomPlantForm
              key="add"
              idPrefix="custom-plant-add"
              heading="Add your own plant"
              initial={emptyCustomPlantFields()}
              submitHidden="new plant"
              check={(fields) => checkCustomPlantFields(fields, catalog)}
              onSubmit={handleAdd}
              onCancel={() => {
                setForm({ kind: 'closed' })
                focusNext.current = ADD_BUTTON_ID
              }}
            />
          )}
          {editing !== undefined && (
            <CustomPlantForm
              key={`edit-${editing.id}`}
              idPrefix="custom-plant-edit"
              heading={`Edit ${editing.name}`}
              initial={customPlantFieldsOf(editing)}
              submitHidden={editing.name}
              check={(fields) => checkCustomPlantFields(fields, catalog, editing.id)}
              onSubmit={(settings) => handleEdit(editing.id, settings)}
              onCancel={() => {
                setForm({ kind: 'closed' })
                focusNext.current = editButtonId(editing.id)
              }}
            />
          )}
        </div>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="custom-plant-message">
        {message}
      </p>
    </section>
  )
}

/**
 * A custom plant's name cell: the name (which labels the row's checkboxes, so it holds
 * just the name), a "Your plant" tag in words, and its Edit and Delete buttons, each named
 * with the plant ("Edit Tomatillo").
 */
function CustomPlantName({
  plant,
  nameId,
  onEdit,
  onDelete,
}: {
  plant: Plant
  nameId: string
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <span className="plant-name custom-plant-name">
      <span id={nameId}>
        <BreakableName name={plant.name} />
      </span>{' '}
      <span className="custom-plant-tag">Your plant</span>
      <span className="custom-plant-actions">
        <button
          id={editButtonId(plant.id)}
          type="button"
          className="custom-plant-action"
          onClick={onEdit}
        >
          Edit <span className="visually-hidden">{plant.name}</span>
        </button>
        <button
          id={deleteButtonId(plant.id)}
          type="button"
          className="custom-plant-action"
          onClick={onDelete}
        >
          Delete <span className="visually-hidden">{plant.name}</span>
        </button>
      </span>
    </span>
  )
}
