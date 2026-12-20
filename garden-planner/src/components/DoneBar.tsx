import { useLayoutEffect, useRef } from 'react'
import type { ScheduleEvent } from '../lib/schedule'
import { eventLabel } from '../lib/agenda'
import { doneAnnouncement } from '../lib/tasks'
import { usePlantCatalog } from './plantCatalogContext'

/** CSS variable for the bar's height; index.css pads the page and scrollport by it. */
const HEIGHT_VARIABLE = '--done-bar-height'

type Props = {
  /** The live message ("… marked done." or "… marked not done."), set after a short delay. */
  message: string
  /** The task just marked done, while it can still be undone. */
  undoEvent: ScheduleEvent | undefined
  onUndo: () => void
  onClose: () => void
}

/**
 * Feedback for Done checkboxes. The visually hidden paragraph is the one polite live
 * region for every done change (not role="status": the schedule summary owns that role).
 * After "marked done", when the task disappears, a bar fixed to the bottom of the viewport
 * also shows the message with Undo and Close. The bar is not live, so nothing is announced
 * twice. While it shows, the page reserves its measured height at the bottom, so it never
 * covers the last rows or a focused element (WCAG 2.4.11). It never closes on a timer.
 */
export function DoneBar({ message, undoEvent, onUndo, onClose }: Props) {
  const catalog = usePlantCatalog()
  const barRef = useRef<HTMLDivElement>(null)
  const shown = undoEvent !== undefined

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!shown || !bar) return
    const root = document.documentElement
    // Re-measured when the bar wraps (narrow screens, zoom), where ResizeObserver exists.
    const update = () => root.style.setProperty(HEIGHT_VARIABLE, `${bar.offsetHeight}px`)
    update()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update)
    observer?.observe(bar)
    return () => {
      observer?.disconnect()
      root.style.removeProperty(HEIGHT_VARIABLE)
    }
  }, [shown])

  return (
    <>
      <p className="visually-hidden" aria-live="polite" data-testid="done-status">
        {message}
      </p>
      {shown && (
        <div ref={barRef} className="done-bar">
          <p>{doneAnnouncement(undoEvent, true, catalog)}</p>
          <div className="button-row">
            <button type="button" onClick={onUndo}>
              Undo<span className="visually-hidden">: {eventLabel(undoEvent, catalog)}</span>
            </button>
            {/* The name starts with the visible text (label in name). */}
            <button type="button" aria-label="Close message" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    </>
  )
}
