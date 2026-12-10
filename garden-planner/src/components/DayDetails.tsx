import { formatWeekdayDate } from '../lib/calendar'
import type { IsoDate } from '../lib/dates'
import type { ScheduleEvent } from '../lib/schedule'
import { hiddenDoneText, splitByDone } from '../lib/tasks'
import { TaskTable, type DoneChangeHandler } from './TaskTable'

export const DAY_DETAILS_HEADING_ID = 'day-details-heading'
const DAY_COMPLETED_HEADING_ID = 'day-completed-heading'

type Props = {
  date: IsoDate | undefined
  /** All of the day's events, done or not. */
  events: readonly ScheduleEvent[]
  done: ReadonlySet<string>
  showCompleted: boolean
  onDoneChange: DoneChangeHandler
  /** Set when a day is chosen (e.g. "Tasks for Wed, Mar 24, 2027: 1 to do."). */
  announcement: string
}

/**
 * Details for the chosen day: tasks to do first, then (with Show completed) done ones
 * under "Completed", otherwise a note saying how many are hidden. The details are not a
 * live region, since they hold checkboxes; a separate hidden line announces the chosen
 * day, so choosing one is announced without moving focus.
 */
export function DayDetails({ date, events, done, showCompleted, onDoneChange, announcement }: Props) {
  const split = splitByDone(events, done)
  return (
    <div className="day-details">
      <p className="visually-hidden" aria-live="polite" data-testid="day-announcement">
        {announcement}
      </p>
      {date === undefined ? (
        <p className="hint">Choose a day to see its planting tasks.</p>
      ) : (
        <>
          {/* tabIndex -1: focus lands here if checking a box leaves its list empty. */}
          <h4 id={DAY_DETAILS_HEADING_ID} tabIndex={-1}>
            Tasks for {formatWeekdayDate(date)}
          </h4>
          {events.length === 0 && <p>No planting tasks on this day.</p>}
          {split.todo.length > 0 && (
            <TaskTable
              tableId="day-todo"
              rowIdPrefix="day"
              labelledBy={DAY_DETAILS_HEADING_ID}
              events={split.todo}
              done={done}
              onDoneChange={onDoneChange}
              isTaskList
              focusFallbackId={DAY_DETAILS_HEADING_ID}
            />
          )}
          {split.done.length > 0 &&
            (showCompleted ? (
              <div className="completed">
                <h5 id={DAY_COMPLETED_HEADING_ID}>Completed</h5>
                <TaskTable
                  tableId="day-completed"
                  rowIdPrefix="day"
                  labelledBy={DAY_COMPLETED_HEADING_ID}
                  events={split.done}
                  done={done}
                  onDoneChange={onDoneChange}
                  isTaskList
                  focusFallbackId={DAY_DETAILS_HEADING_ID}
                />
              </div>
            ) : (
              <p className="hint">
                {split.todo.length === 0 && 'Nothing left to do on this day. '}
                {hiddenDoneText(split.done.length)}
              </p>
            ))}
        </>
      )}
    </div>
  )
}
