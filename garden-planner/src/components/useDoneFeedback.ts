import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type RefObject } from 'react'
import type { ScheduleEvent } from '../lib/schedule'
import { doneAnnouncement, focusTargetAfterHide, taskKey } from '../lib/tasks'
import { usePlantCatalog } from './plantCatalogContext'

/** Delay before re-setting the message, so screen readers see a change every time. */
const ANNOUNCE_DELAY_MS = 100

/** Where to move focus after the next render: a task's checkbox, else a fallback element. */
type PendingFocus = { key: string | undefined; fallbackId: string | undefined }

type Options = {
  /** Contains every task checkbox; searched for the checkbox to focus. */
  rootRef: RefObject<HTMLElement | null>
  /** Focused when nothing better is left (e.g. the Show completed checkbox). */
  lastResortRef: RefObject<HTMLElement | null>
  onDoneChange: (key: string, done: boolean) => void
}

/** A focusable element that is rendered (not inside a `hidden` ancestor). */
function usable(element: HTMLElement | null | undefined): HTMLElement | undefined {
  return element && !element.closest('[hidden]') ? element : undefined
}

function taskCheckboxes(root: ParentNode): HTMLInputElement[] {
  return [...root.querySelectorAll<HTMLInputElement>('input[data-task-key]')]
}

/**
 * Feedback for Done checkboxes: the polite message ("… marked done."), the Undo target,
 * and focus. Checking or unchecking a task always moves it out of its list (into
 * Completed, out of sight, or back to the to-do list), so focus moves to the next task in
 * the same list, else the previous one, else the list's fallback, else `lastResortRef`.
 */
export function useDoneFeedback({ rootRef, lastResortRef, onDoneChange }: Options) {
  const catalog = usePlantCatalog()
  const [message, setMessage] = useState('')
  const [undoEvent, setUndoEvent] = useState<ScheduleEvent | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pendingFocus = useRef<PendingFocus | undefined>(undefined)
  // The task checkbox that last had focus, so closing the message can return there.
  const lastFocusedKey = useRef<string | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  // Runs after every render but acts only when a move is pending. A layout effect runs
  // before paint, so focus never rests on <body> when the old checkbox unmounts.
  useLayoutEffect(() => {
    const pending = pendingFocus.current
    if (pending === undefined) return
    pendingFocus.current = undefined
    const root = rootRef.current
    const checkbox =
      root && pending.key !== undefined
        ? taskCheckboxes(root).find((box) => box.dataset.taskKey === pending.key)
        : undefined
    const fallback =
      pending.fallbackId === undefined ? undefined : document.getElementById(pending.fallbackId)
    const target = usable(checkbox) ?? usable(fallback) ?? lastResortRef.current
    target?.focus()
  })

  function announce(text: string) {
    // Clear first, then set, so the same message twice in a row is announced again.
    setMessage('')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(text), ANNOUNCE_DELAY_MS)
  }

  function handleDoneChange(event: ScheduleEvent, checked: boolean, checkbox: HTMLInputElement) {
    const key = taskKey(event)
    const list = checkbox.closest<HTMLElement>('[data-task-list]')
    const keys = list ? taskCheckboxes(list).map((box) => box.dataset.taskKey ?? '') : []
    pendingFocus.current = {
      key: focusTargetAfterHide(keys, key),
      fallbackId: list?.dataset.focusFallback,
    }
    onDoneChange(key, checked)
    setUndoEvent(checked ? event : undefined)
    announce(doneAnnouncement(event, checked, catalog))
  }

  function undo() {
    if (undoEvent === undefined) return
    onDoneChange(taskKey(undoEvent), false)
    // The Undo button goes away, so focus moves to the restored task.
    pendingFocus.current = { key: taskKey(undoEvent), fallbackId: undefined }
    setUndoEvent(undefined)
    announce(doneAnnouncement(undoEvent, false, catalog))
  }

  /** Clears the message and Undo, e.g. when the user moves on to something else. */
  function dismiss() {
    clearTimeout(timer.current)
    setMessage('')
    setUndoEvent(undefined)
  }

  /** The Close button: dismiss, and return focus to the last task checkbox used. */
  function close() {
    pendingFocus.current = { key: lastFocusedKey.current, fallbackId: undefined }
    dismiss()
  }

  /** Put on the container's onFocus: remembers the last task checkbox that had focus. */
  function trackFocus(event: FocusEvent<HTMLElement>) {
    const key = event.target.dataset.taskKey
    if (key !== undefined) lastFocusedKey.current = key
  }

  return { message, undoEvent, handleDoneChange, undo, dismiss, close, trackFocus }
}
