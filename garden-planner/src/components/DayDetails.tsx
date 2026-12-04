import { plantName } from '../lib/agenda'
import { formatWeekdayDate } from '../lib/calendar'
import type { IsoDate } from '../lib/dates'
import { EVENT_LABELS, formatDateRange } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'

type Props = {
  date: IsoDate | undefined
  events: readonly ScheduleEvent[]
}

/**
 * Details for the chosen day. The wrapper is always rendered as a polite live region, so
 * choosing a day announces its tasks without moving focus.
 */
export function DayDetails({ date, events }: Props) {
  return (
    <div className="day-details" aria-live="polite">
      {date === undefined ? (
        <p className="hint">Choose a day to see its planting tasks.</p>
      ) : (
        <>
          <h3>Tasks for {formatWeekdayDate(date)}</h3>
          {events.length === 0 ? (
            <p>No planting tasks on this day.</p>
          ) : (
            <ul className="events">
              {events.map((event) => (
                <li key={`${event.plantId}-${event.kind}`} className="event">
                  <strong className="event-plant">{plantName(event.plantId)}</strong>{' '}
                  <span className="event-step">{EVENT_LABELS[event.kind]}</span>{' '}
                  <span className="event-dates">{formatDateRange(event.start, event.end)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
