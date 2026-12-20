import { useId, useState } from 'react'
import {
  earlierGeneralNotes,
  earlierPlantNotes,
  MAX_NOTE_LENGTH,
  plantNoteStatus,
  plantsForYear,
  yearOptions,
  type Notes,
  type NotesPlant,
  type PlantNote,
} from '../lib/notes'
import { pageHash } from '../lib/pages'
import { usePlantCatalog } from './plantCatalogContext'

type Props = {
  notes: Notes
  /** Plants in the garden, chosen for spring, fall or both (see gardenPlantIds). */
  gardenPlantIds: readonly string[]
  /** Perennials in the garden (see lib/perennials); listed with the plants, tagged. */
  perennialIds: readonly string[]
  /** The season being planned (see currentSeasonYear); selected when the page opens. */
  currentYear: string
  onGeneralChange: (year: string, text: string) => void
  onPlantChange: (year: string, plantId: string, field: keyof PlantNote, text: string) => void
  /** True when the last save to browser storage failed. */
  saveFailed: boolean
}

export function NotesPage({
  notes,
  gardenPlantIds,
  perennialIds,
  currentYear,
  onGeneralChange,
  onPlantChange,
  saveFailed,
}: Props) {
  const [year, setYear] = useState(currentYear)
  const years = yearOptions(notes, currentYear)
  const yearNotes = notes[year]
  const catalog = usePlantCatalog()
  const plants = plantsForYear(notes, year, gardenPlantIds, catalog, perennialIds)
  const earlierGeneral = earlierGeneralNotes(notes, year)

  return (
    <>
      <div className="card notes-top">
        <div className="note-field notes-year">
          <label htmlFor="notes-year">Year</label>
          <select id="notes-year" value={year} onChange={(e) => setYear(e.target.value)}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <p className="hint">Notes are saved in this browser as you type.</p>
        {/* Polite, and only changes when saving starts or stops failing, not per keystroke. */}
        <div role="status" className="save-status">
          {saveFailed && (
            <p className="save-error">
              Couldn't save your notes in this browser. Its storage may be full or turned off.
              Copy anything important somewhere else before you close this page.
            </p>
          )}
        </div>
      </div>

      <section className="card" aria-labelledby="season-notes-heading">
        <h3 id="season-notes-heading">Season notes</h3>
        <div className="note-field">
          <label htmlFor="season-notes">General notes for {year}</label>
          <textarea
            id="season-notes"
            rows={3}
            maxLength={MAX_NOTE_LENGTH}
            value={yearNotes?.general ?? ''}
            onChange={(e) => onGeneralChange(year, e.target.value)}
          />
        </div>
        {earlierGeneral.length > 0 && (
          <details className="earlier-notes">
            <summary>
              Notes from earlier years ({earlierGeneral.length})
              <span className="visually-hidden">: general notes</span>
            </summary>
            {earlierGeneral.map((entry) => (
              <div key={entry.year} className="earlier-year">
                <h4>{entry.year}</h4>
                <p className="note-text">{entry.general}</p>
              </div>
            ))}
          </details>
        )}
      </section>

      <section className="card" aria-labelledby="plant-notes-heading">
        <h3 id="plant-notes-heading">Plants</h3>
        {plants.length === 0 ? (
          <>
            <p>
              No plants chosen yet. Pick the plants you’re growing on Setup to keep notes for
              each one.
            </p>
            <p className="page-link">
              <a href={pageHash('setup')}>Go to Setup</a>
            </p>
          </>
        ) : (
          // Keyed by year, so switching years starts with every row collapsed again.
          <ul key={year} className="plant-notes-list">
            {plants.map((plant) => (
              <PlantNotes
                key={plant.id}
                plant={plant}
                year={year}
                note={yearNotes?.plants[plant.id]}
                notes={notes}
                onChange={(field, text) => onPlantChange(year, plant.id, field, text)}
              />
            ))}
          </ul>
        )}
      </section>

      <p className="page-link">
        <a href={pageHash('setup')}>Back up everything, including notes, from Setup</a>
      </p>
    </>
  )
}

type PlantNotesProps = {
  plant: NotesPlant
  year: string
  note: PlantNote | undefined
  notes: Notes
  onChange: (field: keyof PlantNote, text: string) => void
}

/**
 * One plant as a compact disclosure row: the name, as a button inside the plant's heading,
 * and a short status beside it. Expanding it shows the two note fields for the year and the plant's
 * notes from earlier years. Open or closed is kept only while the page is shown.
 */
function PlantNotes({ plant, year, note, notes, onChange }: PlantNotesProps) {
  // useId, not the plant id, so ids stay valid for any stored plant id.
  const id = useId()
  const [open, setOpen] = useState(false)
  const earlier = earlierPlantNotes(notes, year, plant.id)
  const status = plantNoteStatus(note, earlier.length)
  // The visually hidden part makes each field's name unique for assistive tech; the
  // visible text comes first, so the name contains what is shown (WCAG 2.5.3).
  const forPlant = `for ${plant.name} in ${year}`

  return (
    <li>
      {/* The heading and its button are named by the plant name alone, the visible label,
          so the name stays short. The status sits beside the button, not in it, and is read
          as the button's description. It is deliberately not a live region: the user
          changes it by typing, and announcing it on every keystroke would be noise. */}
      <div className="plant-notes-row">
        <h4 className="plant-notes-heading">
          <button
            type="button"
            className="plant-notes-toggle"
            aria-expanded={open}
            aria-controls={`${id}-panel`}
            aria-describedby={`${id}-status`}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="plant-notes-icon" aria-hidden="true">
              {open ? '▾' : '▸'}
            </span>
            <span className="plant-notes-name">
              {plant.name}
              {plant.perennial && (
                <>
                  <span className="visually-hidden">,</span>{' '}
                  <span className="task-tag">Perennial</span>
                </>
              )}
            </span>
          </button>
        </h4>
        <p id={`${id}-status`} className="plant-notes-status">
          {status}
        </p>
      </div>
      <div id={`${id}-panel`} className="plant-notes-panel" hidden={!open}>
        <div className="note-field">
          <label htmlFor={`${id}-worked`}>
            Notes{' '}<span className="visually-hidden">{forPlant}</span>
          </label>
          <textarea
            id={`${id}-worked`}
            rows={3}
            maxLength={MAX_NOTE_LENGTH}
            value={note?.worked ?? ''}
            onChange={(e) => onChange('worked', e.target.value)}
          />
        </div>
        <div className="note-field">
          <label htmlFor={`${id}-change`}>
            What I'd do differently{' '}<span className="visually-hidden">{forPlant}</span>
          </label>
          <textarea
            id={`${id}-change`}
            rows={3}
            maxLength={MAX_NOTE_LENGTH}
            value={note?.change ?? ''}
            onChange={(e) => onChange('change', e.target.value)}
          />
        </div>
        {earlier.length > 0 && (
          <details className="earlier-notes">
            <summary>
              Notes from earlier years ({earlier.length})
              <span className="visually-hidden">: {plant.name}</span>
            </summary>
            {earlier.map((entry) => (
              <div key={entry.year} className="earlier-year">
                <h5>{entry.year}</h5>
                <dl>
                  {entry.worked.trim() !== '' && (
                    <>
                      <dt>Notes</dt>
                      <dd className="note-text">{entry.worked}</dd>
                    </>
                  )}
                  {entry.change.trim() !== '' && (
                    <>
                      <dt>What I'd do differently</dt>
                      <dd className="note-text">{entry.change}</dd>
                    </>
                  )}
                </dl>
              </div>
            ))}
          </details>
        )}
      </div>
    </li>
  )
}
