import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { IsoDate } from '../lib/dates'
import type { ScheduleEvent } from '../lib/schedule'
import { splitByDone } from '../lib/tasks'
import {
  addWeeksToStart,
  eventsInWeek,
  eventWeekRange,
  formatWeekRange,
  goToWeekLabel,
  groupWeekEvents,
  initialWeek,
  isWeekInRange,
  nextTodoWeek,
  weekAnnouncement,
  weekHeading,
  weekNavBounds,
  weekStart,
  type WeekGroups,
} from '../lib/week'
import { TaskTable, type DoneChangeHandler } from './TaskTable'

const HEADING_ID = 'week-heading'
const COMPLETED_HEADING_ID = 'week-completed-heading'

/** Delay before setting the announcement after clearing it, so a repeat is announced again. */
const ANNOUNCE_DELAY_MS = 100

/** Group order on screen: most urgent first. */
const GROUPS: readonly { key: keyof WeekGroups; heading: string }[] = [
  { key: 'starting', heading: 'Starting this week' },
  { key: 'lastChance', heading: 'Last chance (window closes this week)' },
  { key: 'stillOpen', heading: 'Still open' },
]

type Props = {
  /** All events, done or not. The week range comes from these, so checking off a task
      never moves the view to another week. */
  events: readonly ScheduleEvent[]
  /** The user's local calendar date, passed in so tests can fix it. */
  today: IsoDate
  done: ReadonlySet<string>
  showCompleted: boolean
  onDoneChange: DoneChangeHandler
  /** Called when the user moves to another week. */
  onWeekChange?: () => void
  /** Hides the week (but not `children`) while every task is done and hidden, keeping
      it mounted so Undo returns to the same week. */
  hidden?: boolean
  /** Rendered after the week's tasks and before its Completed section (the Show completed
      checkbox), so the layout matches the list view. */
  children?: ReactNode
}

/** Changes when the first or last week with events changes. */
function rangeKey(events: readonly ScheduleEvent[]): string {
  const range = eventWeekRange(events)
  return range ? `${range.first}/${range.last}` : ''
}

/**
 * One week, Sunday to Saturday. Each task overlapping the week is listed once, under
 * Starting this week, Last chance or Still open. Done tasks are hidden, or with Show
 * completed listed under Completed at the end.
 */
export function WeekView({
  events,
  today,
  done,
  showCompleted,
  onDoneChange,
  onWeekChange,
  hidden = false,
  children,
}: Props) {
  const [week, setWeek] = useState<IsoDate>(() => initialWeek(events, done, today))
  // Announced after the Previous / This week / Next buttons, since focus stays on the button.
  const [announcement, setAnnouncement] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const focusHeading = useRef(false)

  useEffect(() => () => clearTimeout(timer.current), [])

  // When the schedule's week range changes and the shown week is no longer inside it,
  // jump to the new initial week. (State adjusted during render, as in Calendar.)
  const currentRange = rangeKey(events)
  const [seenRange, setSeenRange] = useState(currentRange)
  if (seenRange !== currentRange) {
    setSeenRange(currentRange)
    if (!isWeekInRange(week, events)) {
      setWeek(initialWeek(events, done, today))
      // Cleared, so the next button press always changes the text and is announced.
      setAnnouncement('')
    }
  }

  // After the jump button (which goes away), move focus to the new week's heading.
  useLayoutEffect(() => {
    if (!focusHeading.current) return
    focusHeading.current = false
    headingRef.current?.focus()
  }, [week])

  function showWeek(next: IsoDate, announce: boolean) {
    setWeek(next)
    // Clear first, then set, so the text always changes and is announced.
    clearTimeout(timer.current)
    setAnnouncement('')
    if (announce) {
      const text = weekAnnouncement(next, today)
      timer.current = setTimeout(() => setAnnouncement(text), ANNOUNCE_DELAY_MS)
    }
    onWeekChange?.()
  }

  const bounds = weekNavBounds(week, events)
  const previous = addWeeksToStart(week, -1)
  const next = addWeeksToStart(week, 1)
  const thisWeek = weekStart(today)
  const showThisWeek = isWeekInRange(thisWeek, events)
  const onThisWeek = week === thisWeek

  const split = splitByDone(eventsInWeek(events, week), done)
  const groups = groupWeekEvents(split.todo, week)
  const jumpTarget = split.todo.length === 0 ? nextTodoWeek(events, done, week) : undefined

  return (
    <>
      <div className="week-view" hidden={hidden}>
        {/* aria-disabled, not disabled, so focus stays on a button that reaches the end. */}
        <div className="button-row week-nav">
          <button
            type="button"
            aria-label={`Previous week (${formatWeekRange(previous)})`}
            aria-disabled={!bounds.hasPrevious}
            onClick={() => bounds.hasPrevious && showWeek(previous, true)}
          >
            <span aria-hidden="true">‹ </span>Previous week
          </button>
          {showThisWeek && (
            <button
              type="button"
              aria-disabled={onThisWeek}
              onClick={() => !onThisWeek && showWeek(thisWeek, true)}
            >
              This week
            </button>
          )}
          <button
            type="button"
            aria-label={`Next week (${formatWeekRange(next)})`}
            aria-disabled={!bounds.hasNext}
            onClick={() => bounds.hasNext && showWeek(next, true)}
          >
            Next week<span aria-hidden="true"> ›</span>
          </button>
        </div>

        {/* Always rendered, so the text change is announced. aria-live without role="status"
            keeps the schedule summary the card's only status role. */}
        <p className="visually-hidden" aria-live="polite" data-testid="week-announcement">
          {announcement}
        </p>

        {/* tabIndex -1: focused after the jump button, or when the week's last task is checked. */}
        <h4 id={HEADING_ID} ref={headingRef} tabIndex={-1} className="week-heading">
          {weekHeading(week, today)}
        </h4>

        {split.todo.length === 0 ? (
          <>
            <p className="week-empty">Nothing to do this week.</p>
            {jumpTarget !== undefined && (
              <div className="button-row">
                <button
                  type="button"
                  onClick={() => {
                    focusHeading.current = true
                    // Not announced: focus lands on the heading, which names the week.
                    showWeek(jumpTarget, false)
                  }}
                >
                  {goToWeekLabel(jumpTarget)}
                </button>
              </div>
            )}
          </>
        ) : (
          // One focus list across the groups, so checking off a group's last task moves
          // focus on to the next group.
          <div data-task-list="" data-focus-fallback={HEADING_ID}>
            {GROUPS.filter((g) => groups[g.key].length > 0).map((g) => (
              <div key={g.key} className="week-group">
                <h5 id={`week-group-${g.key}`}>{g.heading}</h5>
                <TaskTable
                  tableId={`week-${g.key}`}
                  rowIdPrefix="week"
                  labelledBy={`week-group-${g.key}`}
                  events={groups[g.key]}
                  done={done}
                  onDoneChange={onDoneChange}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {children}

      {showCompleted && split.done.length > 0 && (
        <div className="completed">
          <h5 id={COMPLETED_HEADING_ID}>Completed</h5>
          <TaskTable
            tableId="week-completed"
            rowIdPrefix="week"
            labelledBy={COMPLETED_HEADING_ID}
            events={split.done}
            done={done}
            onDoneChange={onDoneChange}
            isTaskList
            focusFallbackId={HEADING_ID}
          />
        </div>
      )}
    </>
  )
}
