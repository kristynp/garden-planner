import type { KeyboardEvent } from 'react'
import { plantName } from '../lib/agenda'
import { formatWeekdayDate } from '../lib/calendar'
import { parseIsoDate, type IsoDate } from '../lib/dates'
import { SHORT_EVENT_LABELS } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'

const MAX_CHIPS = 3

type Props = {
  date: IsoDate
  events: readonly ScheduleEvent[]
  isToday: boolean
  isActive: boolean
  isSelected: boolean
  onSelect: (date: IsoDate) => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>, date: IsoDate) => void
}

function taskCount(count: number): string {
  return `${count} planting ${count === 1 ? 'task' : 'tasks'}`
}

/**
 * One day of the month grid: a button (roving tabindex) with the day number, a "Today"
 * marker, and either up to three step chips (wide screens) or a task count (narrow
 * screens; CSS hides the other, which also hides it from screen readers).
 */
export function CalendarDay({ date, events, isToday, isActive, isSelected, onSelect, onKeyDown }: Props) {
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
              <span className="visually-hidden">, {taskCount(events.length)}</span>
            </span>
            <span className="day-chips">
              {shown.map((e) => (
                <span key={`${e.plantId}-${e.kind}`} className={`chip chip-${e.kind}`}>
                  <span className="visually-hidden">, </span>
                  {plantName(e.plantId)} <span className="chip-step">{SHORT_EVENT_LABELS[e.kind]}</span>
                </span>
              ))}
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
