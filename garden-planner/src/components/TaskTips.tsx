import { useState } from 'react'
import { plantName } from '../lib/agenda'

type Props = {
  plantId: string
  tips: string
  /** Unique on the page; the tips panel's id. */
  panelId: string
}

/**
 * A small "Tips" disclosure for a task: a button that shows or hides the plant's growing
 * tips right under it. Starts closed; the open state is local and not saved. The button's
 * name starts with its visible text ("Tips for Basil"), and the ▸/▾ shows the state by
 * shape as well as aria-expanded.
 */
export function TaskTips({ plantId, tips, panelId }: Props) {
  const [open, setOpen] = useState(false)
  return (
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
        <span className="task-tips-label">Tips</span>{' '}
        <span className="visually-hidden">for {plantName(plantId)}</span>
      </button>
      <p id={panelId} className="task-tips-text" hidden={!open}>
        {tips}
      </p>
    </div>
  )
}
