import { useEffect, useRef, useState, type ReactNode } from 'react'
import { findPerennial, isCustomPerennial } from '../lib/catalog'
import {
  checkCustomPerennialFields,
  customPerennialFieldsOf,
  deletePerennialQuestion,
  emptyCustomPerennialFields,
  type CustomPerennialSettings,
} from '../lib/customPerennials'
import { careTaskText, type Perennial } from '../lib/perennials'
import { CustomPerennialForm } from './CustomPerennialForm'
import { usePlantCatalog } from './plantCatalogContext'
import { PlantPhoto } from './PlantPhoto'

const HEADING_ID = 'perennials-heading'
const GARDEN_COL_ID = 'perennials-garden-col'
const ADD_BUTTON_ID = 'custom-perennial-add-button'
const FORM_AREA_ID = 'custom-perennial-form-area'
const QUESTION_ID = 'custom-perennial-delete-question'

/** Delay before setting the message, so the same message twice in a row is read again. */
const ANNOUNCE_DELAY_MS = 100

const checkboxId = (perennialId: string) => `in-garden-${perennialId}`
const editButtonId = (perennialId: string) => `custom-perennial-edit-${perennialId}`
const deleteButtonId = (perennialId: string) => `custom-perennial-delete-${perennialId}`

/** What the form area shows: nothing, the add form, or the edit form for a perennial. */
type FormMode = { kind: 'closed' } | { kind: 'add' } | { kind: 'edit'; id: string }

type Props = {
  perennialIds: readonly string[]
  onToggle: (id: string, chosen: boolean) => void
  /** Adds one of the user's own perennials (settings already checked); returns its id. */
  onAddPerennial: (settings: CustomPerennialSettings) => string
  onEditPerennial: (id: string, settings: CustomPerennialSettings) => void
  /** Deletes one of the user's own perennials, with its choice, done tasks and notes. */
  onDeletePerennial: (id: string) => void
}

/**
 * The perennials as a table like the plant table: one row per perennial, with an "In my
 * garden" checkbox named by its column header plus the perennial ("In my garden Lilac"),
 * so the visible header is the label. Each name has the same small decorative photo (or
 * placeholder) as the plant table, and a quiet "Care" toggle under it. A chosen perennial's
 * tasks join the plan.
 *
 * The user's own perennials (see lib/customPerennials) are listed alphabetically with the
 * rest, with a "Your plant" tag, the no-photo placeholder, and Edit and Delete buttons, as
 * in PlantPicker. Delete asks first, in the row. "Add your own perennial" under the table
 * opens the perennial form; Edit opens the same form there. One polite live region says
 * what was added, saved or deleted. Focus: after adding, to the new perennial's checkbox
 * (it isn't ticked); after saving or cancelling an edit, to its Edit button; after
 * deleting, or cancelling the add form, to the "Add your own perennial" button.
 */
export function PerennialPicker({
  perennialIds,
  onToggle,
  onAddPerennial,
  onEditPerennial,
  onDeletePerennial,
}: Props) {
  const catalog = usePlantCatalog()
  const chosen = new Set(perennialIds)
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

  const editing = form.kind === 'edit' ? findPerennial(catalog, form.id) : undefined

  function handleAdd(settings: CustomPerennialSettings) {
    const id = onAddPerennial(settings)
    setForm({ kind: 'closed' })
    focusNext.current = checkboxId(id)
    announce(`Added ${settings.name} to the perennials.`)
  }

  function handleEdit(id: string, settings: CustomPerennialSettings) {
    onEditPerennial(id, settings)
    setForm({ kind: 'closed' })
    focusNext.current = editButtonId(id)
    announce(`Saved ${settings.name}.`)
  }

  function handleDelete(perennial: Perennial) {
    onDeletePerennial(perennial.id)
    setConfirmingId(undefined)
    if (form.kind === 'edit' && form.id === perennial.id) setForm({ kind: 'closed' })
    focusNext.current = ADD_BUTTON_ID
    announce(`Deleted ${perennial.name}.`)
  }

  function openEdit(id: string) {
    setConfirmingId(undefined)
    if (form.kind === 'edit' && form.id === id) {
      // Already open: nothing re-renders, so focus its first field now.
      document.getElementById('custom-perennial-edit-name')?.focus()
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

  function confirmQuestion(perennial: Perennial) {
    return (
      <div className="restore-confirm custom-plant-confirm">
        <p id={QUESTION_ID} tabIndex={-1} className="restore-confirm-message">
          {deletePerennialQuestion(perennial.name)}
        </p>
        <div className="button-row">
          <button type="button" onClick={() => handleDelete(perennial)}>
            Yes, delete <span className="visually-hidden">{perennial.name}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              focusNext.current = deleteButtonId(perennial.id)
              setConfirmingId(undefined)
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    // Not a named region: the table carries the "Perennials" name, so it isn't announced twice.
    <section className="card">
      <h3 id={HEADING_ID}>Perennials</h3>
      <p className="hint">Plants that come back every year. Their yearly care joins your plan.</p>
      <table className="plant-table perennial-table" aria-labelledby={HEADING_ID}>
        <thead>
          <tr>
            <th scope="col">Perennial</th>
            <th scope="col" id={GARDEN_COL_ID} className="garden-col">
              In my garden
            </th>
          </tr>
        </thead>
        <tbody>
          {catalog.perennials.map((perennial) => {
            const custom = isCustomPerennial(catalog, perennial.id)
            return (
              <PerennialRows
                key={perennial.id}
                perennial={perennial}
                chosen={chosen.has(perennial.id)}
                onToggle={(value) => onToggle(perennial.id, value)}
                actions={
                  custom
                    ? {
                        onEdit: () => openEdit(perennial.id),
                        onDelete: () => openConfirm(perennial.id),
                      }
                    : undefined
                }
                confirm={
                  custom && confirmingId === perennial.id ? confirmQuestion(perennial) : undefined
                }
              />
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
          Add your own perennial
        </button>
        <div id={FORM_AREA_ID}>
          {form.kind === 'add' && (
            <CustomPerennialForm
              key="add"
              idPrefix="custom-perennial-add"
              heading="Add your own perennial"
              initial={emptyCustomPerennialFields()}
              submitHidden="new perennial"
              check={(fields) => checkCustomPerennialFields(fields, catalog)}
              onSubmit={handleAdd}
              onCancel={() => {
                setForm({ kind: 'closed' })
                focusNext.current = ADD_BUTTON_ID
              }}
            />
          )}
          {editing !== undefined && (
            <CustomPerennialForm
              key={`edit-${editing.id}`}
              idPrefix="custom-perennial-edit"
              heading={`Edit ${editing.name}`}
              initial={customPerennialFieldsOf(editing)}
              submitHidden={editing.name}
              check={(fields) => checkCustomPerennialFields(fields, catalog, editing.id)}
              onSubmit={(settings) => handleEdit(editing.id, settings)}
              onCancel={() => {
                setForm({ kind: 'closed' })
                focusNext.current = editButtonId(editing.id)
              }}
            />
          )}
        </div>
      </div>
      <p className="visually-hidden" aria-live="polite" data-testid="custom-perennial-message">
        {message}
      </p>
    </section>
  )
}

/**
 * A perennial's row, plus (while its Care toggle is open) a second row whose one cell spans
 * the table and lists the care tasks, so the list gets the full width even at 320px. The
 * toggle (▸/▾ shows the state by shape as well as aria-expanded) stays in the name cell, so
 * opening it never moves the checkbox. The row header is named by the perennial alone,
 * not the toggle. Open or closed is local and not saved.
 *
 * One of the user's own perennials (`actions` set) also has a "Your plant" tag after its
 * name and Edit and Delete buttons under the Care toggle, each named with the perennial
 * ("Edit Rose"); Delete's question (`confirm`) opens in the same cell.
 */
function PerennialRows({
  perennial,
  chosen,
  onToggle,
  actions,
  confirm,
}: {
  perennial: Perennial
  chosen: boolean
  onToggle: (chosen: boolean) => void
  actions?: { onEdit: () => void; onDelete: () => void }
  confirm?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const nameId = `perennial-name-${perennial.id}`
  const panelId = `perennial-care-${perennial.id}`
  return (
    <>
      <tr className={open ? 'perennial-row perennial-row-open' : 'perennial-row'}>
        <th scope="row" aria-labelledby={nameId}>
          <div className="plant-cell perennial-cell">
            <PlantPhoto plantId={perennial.id} />
            <div className="plant-name">
              {/* The checkbox and row header are labelled by this span: just the name. */}
              <span id={nameId} className="perennial-name">
                {perennial.name}
              </span>
              {actions !== undefined && (
                <>
                  {' '}
                  <span className="custom-plant-tag">Your plant</span>
                </>
              )}
              <div className="task-tips">
                <button
                  type="button"
                  className="task-tips-toggle"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => setOpen((o) => !o)}
                >
                  <span className="task-tips-icon" aria-hidden="true">
                    {open ? '▾' : '▸'}
                  </span>
                  <span className="task-tips-label">Care</span>{' '}
                  <span className="visually-hidden">for {perennial.name}</span>
                </button>
              </div>
              {actions !== undefined && (
                <span className="custom-plant-actions">
                  <button
                    id={editButtonId(perennial.id)}
                    type="button"
                    className="custom-plant-action"
                    onClick={actions.onEdit}
                  >
                    Edit <span className="visually-hidden">{perennial.name}</span>
                  </button>
                  <button
                    id={deleteButtonId(perennial.id)}
                    type="button"
                    className="custom-plant-action"
                    onClick={actions.onDelete}
                  >
                    Delete <span className="visually-hidden">{perennial.name}</span>
                  </button>
                </span>
              )}
            </div>
          </div>
          {confirm}
        </th>
        <td className="season-cell garden-cell">
          <input
            id={checkboxId(perennial.id)}
            type="checkbox"
            aria-labelledby={`${GARDEN_COL_ID} ${nameId}`}
            checked={chosen}
            onChange={(e) => onToggle(e.currentTarget.checked)}
          />
        </td>
      </tr>
      <tr className="perennial-care-row" hidden={!open}>
        <td colSpan={2}>
          <ul
            id={panelId}
            className="task-tips-text perennial-care-list"
            aria-label={`Care for ${perennial.name}`}
          >
            {perennial.care.map((task) => (
              <li key={task.action}>{careTaskText(task)}</li>
            ))}
          </ul>
        </td>
      </tr>
    </>
  )
}
