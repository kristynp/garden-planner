import type { KeyboardEvent } from 'react'
import { eventSubject } from '../lib/agenda'
import { usePlantCatalog } from './plantCatalogContext'
import { formatWeekdayDate } from '../lib/calendar'
import { parseIsoDate, type IsoDate } from '../lib/dates'
import { CHIP_COLOR_KIND, chipStep } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'
import { countDone, isDone, taskKey } from '../lib/tasks'

const MAX_CHIPS = 3

type Props = {
  date: IsoDate
  /** The events shown on this day: done ones only when Show completed is on. */
  events: readonly ScheduleEvent[]
  done: ReadonlySet<string>
  isToday: boolean
  isActive: boolean
  isSelected: boolean
  onSelect: (date: IsoDate) => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, date: IsoDate) => void
}

function taskCount(count: number, doneCount: number): string {
  const tasks = `${count} ${count === 1 ? 'task' : 'tasks'}`
  return doneCount > 0 ? `${tasks}, ${doneCount} done` : tasks
}

/**
 * One day of the month grid: a button (roving tabindex) with the day number, a "Today"
 * marker, and either up to three step chips (wide screens) or a task count (narrow
 * screens; CSS hides the other, which also hides it from screen readers). Done tasks'
 * chips get a check mark, a strikethrough and "done" for screen readers. A perennial's care
 * chip names its action ("Lilac Prune"; no planting step uses those words), with
 * ", perennial care" for screen readers.
 */
export function CalendarDay({ date, events, done, isToday, isActive, isSelected, onSelect, onKeyDown }: Props) {
  const catalog = usePlantCatalog()
  const shown = events.slice(0, MAX_CHIPS)
  const more = events.length - shown.length
  const classes = ['day', isToday && 'day-today', isSelected && 'day-selected'].filter(Boolean)
  return (
    <td>
      <button
        type="button"
        className={classes.join(' ')}
        data-date={date}
        tabIndex={isActive ? 0 : -1}
        aria-current={isToday ? 'date' : undefined}
        onClick={() => onSelect(date)}
        onKeyDown={(e) => onKeyDown(e, date)}
      >
        <span className="day-head">
          <span className="day-number" aria-hidden="true">
            {parseIsoDate(date).day}
          </span>
          <span className="visually-hidden">{formatWeekdayDate(date)}</span>
          {isToday && (
            <span className="day-today-label">
              <span className="visually-hidden">, </span>Today
            </span>
          )}
        </span>
        {events.length > 0 && (
          <>
            <span className="day-count">
              <span aria-hidden="true">{events.length}</span>
              <span className="visually-hidden">, {taskCount(events.length, countDone(events, done))}</span>
            </span>
            <span className="day-chips">
              {shown.map((e) => {
                const chipDone = isDone(e, done)
                const subject = eventSubject(e, catalog)
                return (
                  <span
                    key={taskKey(e)}
                    className={`chip chip-${CHIP_COLOR_KIND[e.kind]}${chipDone ? ' chip-done' : ''}`}
                  >
                    <span className="visually-hidden">, </span>
                    {chipDone && <span aria-hidden="true">✓ </span>}
                    {subject !== undefined && `${subject} `}
                    <span className="chip-step">{chipStep(e)}</span>
                    {e.kind === 'perennialCare' && (
                      <span className="visually-hidden">, perennial care</span>
                    )}
                    {chipDone && <span className="visually-hidden"> (done)</span>}
                  </span>
                )
              })}
              {more > 0 && (
                <span className="day-more">
                  <span className="visually-hidden">, </span>+{more} more
                </span>
              )}
            </span>
          </>
        )}
      </button>
    </td>
  )
}
