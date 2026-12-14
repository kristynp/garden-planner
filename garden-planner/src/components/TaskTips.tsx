import { useState } from 'react'

type Props = {
  /** What the tips are about, for the button's name: a plant's name, or "fertilizing". */
  subject: string
  tips: string
  /** Unique on the page; the tips panel's id. */
  panelId: string
}

/**
 * A small "Tips" disclosure for a task: a button that shows or hides the task's tips (a
 * plant's growing tips, or the fertilizing tips) right under it. Starts closed; the open
 * state is local and not saved. The button's name starts with its visible text ("Tips for
 * Basil"), and the ▸/▾ shows the state by shape as well as aria-expanded.
 */
export function TaskTips({ subject, tips, panelId }: Props) {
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
        <span className="visually-hidden">for {subject}</span>
      </button>
      <p id={panelId} className="task-tips-text" hidden={!open}>
        {tips}
      </p>
    </div>
  )
}
