import { useEffect, useRef, useState, type FormEvent } from 'react'
import { HYDRO_PLANTS } from '../lib/hydroPlants'
import {
  catalogPlantSummary,
  entryCatalogPlant,
  MAX_PLANT_NAME_LENGTH,
  sortedEntries,
  type HydroPlantEntry,
} from '../lib/hydroponics'
import { MAX_NOTE_LENGTH } from '../lib/notes'

/** Catalog names offered as suggestions while typing, alphabetical. */
const SUGGESTIONS = HYDRO_PLANTS.map((p) => p.name).sort((a, b) =>
  a.localeCompare(b, 'en', { sensitivity: 'base' }),
)

type Props = {
  /** General notes about the user's hydroponics, as typed. */
  generalNotes: string
  onGeneralNotesChange: (notes: string) => void
  plants: readonly HydroPlantEntry[]
  /** Adds a plant; returns an error message if the name was refused. */
  onAdd: (name: string) => { error?: string; name?: string }
  onNotesChange: (entryId: string, notes: string) => void
  onRemove: (entryId: string) => void
  /** How many unit slots hold an entry (only the user's own plants are stored by entry). */
  slotsHolding: (entryId: string) => number
  /** True when the last save to browser storage failed. */
  saveFailed: boolean
}

/**
 * "Hydroponics notes": general notes, then a compact list of plants (add one by name, with
 * catalog names suggested; keep notes for each; remove one after confirming). All notes are
 * saved as typed.
 */
export function HydroponicsNotes({
  generalNotes,
  onGeneralNotesChange,
  plants,
  onAdd,
  onNotesChange,
  onRemove,
  slotsHolding,
  saveFailed,
}: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  // "Added …" or "Removed …", read out politely; empty until the user does something.
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = onAdd(name)
    if (result.error !== undefined) {
      setError(result.error)
      setMessage('')
      return
    }
    setError('')
    setName('')
    setMessage(`Added ${result.name ?? name}.`)
  }

  function handleRemove(entry: HydroPlantEntry) {
    onRemove(entry.id)
    setMessage(`Removed ${entry.name}.`)
    // The removed plant's controls are gone, so focus goes back to the name field.
    inputRef.current?.focus()
  }

  const describedBy = error === '' ? 'hydro-add-hint' : 'hydro-add-error hydro-add-hint'

  return (
    <section className="card" aria-labelledby="hydro-notes-heading">
      <h3 id="hydro-notes-heading">Hydroponics notes</h3>
      {/* Polite, and only changes when saving starts or stops failing, not per keystroke. */}
      <div role="status" className="save-status">
        {saveFailed && (
          <p className="save-error">
            Couldn’t save your changes in this browser. Its storage may be full or turned off.
            Copy anything important somewhere else before you close this page.
          </p>
        )}
      </div>
      <div className="note-field hydro-general-notes">
        <label htmlFor="hydro-general-notes">General notes</label>
        <textarea
          id="hydro-general-notes"
          rows={3}
          maxLength={MAX_NOTE_LENGTH}
          value={generalNotes}
          onChange={(e) => onGeneralNotesChange(e.target.value)}
        />
      </div>

      <h4 className="hydro-plants-heading">Plants</h4>
      <form className="hydro-add" onSubmit={handleSubmit} noValidate>
        <label htmlFor="hydro-add-name">Plant name</label>
        <div className="hydro-add-row">
          <input
            ref={inputRef}
            id="hydro-add-name"
            type="text"
            list="hydro-plant-names"
            autoComplete="off"
            maxLength={MAX_PLANT_NAME_LENGTH}
            value={name}
            aria-describedby={describedBy}
            aria-invalid={error === '' ? undefined : true}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
          />
          <button type="submit">Add</button>
        </div>
        <datalist id="hydro-plant-names">
          {SUGGESTIONS.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
        <p id="hydro-add-hint" className="hint">
          Pick a plant from the nutrient guide, or type your own.
        </p>
        {/* Always rendered (empty when valid) as a polite live region, like the fertilize
            interval's error, and tied to the field by aria-describedby. */}
        <p
          id="hydro-add-error"
          aria-live="polite"
          className={error === '' ? 'field-error-empty' : 'field-error'}
        >
          {error}
        </p>
      </form>

      <p className="visually-hidden" aria-live="polite">
        {message}
      </p>

      {plants.length === 0 ? (
        <p className="hydro-empty">No plants yet. Add ones that have grown well, with notes on each.</p>
      ) : (
        <ul className="hydro-plant-list">
          {sortedEntries(plants).map((entry) => (
            <EntryItem
              key={entry.id}
              entry={entry}
              slotCount={slotsHolding(entry.id)}
              onNotesChange={(notes) => onNotesChange(entry.id, notes)}
              onRemove={() => handleRemove(entry)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

type EntryItemProps = {
  entry: HydroPlantEntry
  slotCount: number
  onNotesChange: (notes: string) => void
  onRemove: () => void
}

/**
 * One plant as a compact row: its name (with the guide's numbers for a catalog plant), a
 * Notes toggle and Remove. The name is plain text, not a heading: the list already groups
 * the plants, and the toggle and Remove carry the name in their accessible names. The
 * toggle is a disclosure button, like the Notes page's plant rows, and its panel sits below
 * the whole row, so opening it never moves the row; only the space below grows. A native
 * <details> can't do that here: its content always opens inside the details box, which sits
 * between the name and Remove. Open or closed is kept only while the page is shown. Remove
 * asks first, in a box below the row, and focus moves to its message.
 */
function EntryItem({ entry, slotCount, onNotesChange, onRemove }: EntryItemProps) {
  const id = `hydro-plant-${entry.id}`
  const catalogPlant = entryCatalogPlant(entry)
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const confirmRef = useRef<HTMLParagraphElement>(null)
  const removeRef = useRef<HTMLButtonElement>(null)
  // Set when Cancel is pressed, so focus returns to Remove.
  const focusRemove = useRef(false)

  // Focus the confirmation's message when it appears, so it's read out; after Cancel,
  // return focus to Remove.
  useEffect(() => {
    if (confirming) {
      confirmRef.current?.focus()
    } else if (focusRemove.current) {
      focusRemove.current = false
      removeRef.current?.focus()
    }
  }, [confirming])

  const hasNotes = entry.notes.trim() !== ''
  const slotText =
    slotCount === 0
      ? ''
      : ` It will also be taken out of ${slotCount === 1 ? '1 slot' : `${slotCount} slots`} in your units.`

  return (
    <li className="hydro-plant">
      <div className="hydro-plant-row">
        <div className="hydro-plant-title">
          <p className="hydro-plant-name">{entry.name}</p>
          {catalogPlant !== undefined && (
            <p className="hydro-plant-guide">{catalogPlantSummary(catalogPlant)}</p>
          )}
        </div>
        <button
          type="button"
          className="hydro-notes-toggle"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          // "Show notes for Basil" or "Add notes for Basil": contains the visible words
          // (2.5.3) and differs from the field's label ("Notes for Basil").
          aria-label={`${hasNotes ? 'Show notes' : 'Add notes'} for ${entry.name}`}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="plant-notes-icon" aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
          {hasNotes ? 'Notes' : 'Add notes'}
        </button>
        <button
          ref={removeRef}
          type="button"
          className="hydro-remove"
          onClick={() => setConfirming(true)}
        >
          Remove{' '}<span className="visually-hidden">{entry.name}</span>
        </button>
      </div>
      <div id={`${id}-panel`} className="hydro-notes-panel" hidden={!open}>
        <div className="note-field">
          <label htmlFor={`${id}-notes`}>Notes for {entry.name}</label>
          <textarea
            id={`${id}-notes`}
            rows={3}
            maxLength={MAX_NOTE_LENGTH}
            value={entry.notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        </div>
      </div>
      {confirming && (
        <div className="restore-confirm hydro-remove-confirm">
          <p ref={confirmRef} tabIndex={-1} className="restore-confirm-message">
            Remove {entry.name} and its notes?{slotText}
          </p>
          <div className="button-row">
            <button type="button" onClick={onRemove}>
              Yes, remove{' '}<span className="visually-hidden">{entry.name}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                focusRemove.current = true
                setConfirming(false)
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
