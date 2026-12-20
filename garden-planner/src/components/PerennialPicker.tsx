import { useState } from 'react'
import { careTaskText, PERENNIALS, type Perennial } from '../lib/perennials'
import { PlantPhoto } from './PlantPhoto'

const HEADING_ID = 'perennials-heading'
const GARDEN_COL_ID = 'perennials-garden-col'

type Props = {
  perennialIds: readonly string[]
  onToggle: (id: string, chosen: boolean) => void
}

/**
 * The perennials as a table like the plant table: one row per perennial, with an "In my
 * garden" checkbox named by its column header plus the perennial ("In my garden Lilac"),
 * so the visible header is the label. Each name has the same small decorative photo (or
 * placeholder) as the plant table, and a quiet "Care" toggle under it. A chosen perennial's
 * tasks join the plan.
 */
export function PerennialPicker({ perennialIds, onToggle }: Props) {
  const chosen = new Set(perennialIds)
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
          {PERENNIALS.map((perennial) => (
            <PerennialRows
              key={perennial.id}
              perennial={perennial}
              chosen={chosen.has(perennial.id)}
              onToggle={(value) => onToggle(perennial.id, value)}
            />
          ))}
        </tbody>
      </table>
    </section>
  )
}

/**
 * A perennial's row, plus (while its Care toggle is open) a second row whose one cell spans
 * the table and lists the care tasks, so the list gets the full width even at 320px. The
 * toggle (▸/▾ shows the state by shape as well as aria-expanded) stays in the name cell, so
 * opening it never moves the checkbox. The row header is named by the perennial alone,
 * not the toggle. Open or closed is local and not saved.
 */
function PerennialRows({
  perennial,
  chosen,
  onToggle,
}: {
  perennial: Perennial
  chosen: boolean
  onToggle: (chosen: boolean) => void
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
            </div>
          </div>
        </th>
        <td className="season-cell garden-cell">
          <input
            id={`in-garden-${perennial.id}`}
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
