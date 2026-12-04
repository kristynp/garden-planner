import { plantName } from '../lib/agenda'
import { EVENT_LABELS, formatDateRange } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'
import { isDone, taskKey } from '../lib/tasks'

export type DoneChangeHandler = (
  event: ScheduleEvent,
  done: boolean,
  checkbox: HTMLInputElement,
) => void

type Props = {
  /** Unique per table on the page; prefixes the column header ids. */
  tableId: string
  /** Unique per view (e.g. "list", "day"); prefixes the row ids. A task appears once per view. */
  rowIdPrefix: string
  /** Id of the heading that names the table (the month, day or "Completed"). */
  labelledBy: string
  events: readonly ScheduleEvent[]
  done: ReadonlySet<string>
  onDoneChange: DoneChangeHandler
  /** Marks this table as one list for moving focus when a task leaves it (see useDoneFeedback). */
  isTaskList?: boolean
  /** Id of the element to focus if the table's last task leaves it. */
  focusFallbackId?: string
}

/**
 * Tasks as a table: Task, Dates and Done columns. Each Done checkbox is named by its
 * column header plus its row's task ("Done Tomato: Start seeds indoors"), so the visible
 * header is the label and every name is unique. A done task is struck through and says
 * "Completed" in text.
 */
export function TaskTable({
  tableId,
  rowIdPrefix,
  labelledBy,
  events,
  done,
  onDoneChange,
  isTaskList = false,
  focusFallbackId,
}: Props) {
  const doneHeaderId = `${tableId}-done-col`
  return (
    <table
      className="task-table"
      aria-labelledby={labelledBy}
      data-task-list={isTaskList ? '' : undefined}
      data-focus-fallback={focusFallbackId}
    >
      <thead>
        <tr>
          <th scope="col" className="task-col">
            Task
          </th>
          <th scope="col" className="dates-col">
            Dates
          </th>
          <th scope="col" id={doneHeaderId} className="done-col">
            Done
          </th>
        </tr>
      </thead>
      <tbody>
        {events.map((event) => {
          const key = taskKey(event)
          const taskId = `${rowIdPrefix}-task-${key}`
          const eventDone = isDone(event, done)
          return (
            <tr key={key} className={eventDone ? 'event-done' : undefined}>
              <th scope="row" className="task-cell">
                <span id={taskId} className="task-name">
                  <strong>{plantName(event.plantId)}</strong>: {EVENT_LABELS[event.kind]}
                </span>
                {eventDone && <span className="event-done-marker"> Completed</span>}
              </th>
              <td className="dates-cell">{formatDateRange(event.start, event.end)}</td>
              <td className="done-cell">
                <input
                  type="checkbox"
                  data-task-key={key}
                  aria-labelledby={`${doneHeaderId} ${taskId}`}
                  checked={eventDone}
                  onChange={(e) => onDoneChange(event, e.currentTarget.checked, e.currentTarget)}
                />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
