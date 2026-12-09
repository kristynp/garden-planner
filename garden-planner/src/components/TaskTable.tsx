import { plantName, plantTips } from '../lib/agenda'
import { EVENT_LABELS, formatDateRange } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'
import { isDone, taskKey } from '../lib/tasks'
import { TaskTips } from './TaskTips'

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
 *
 * A task whose plant has growing tips gets a "Tips" toggle in its task cell, which shows
 * the tips under the task. The row header is named by the task (and "Completed") only, via
 * aria-labelledby, so the toggle and tips should not be read again with every cell of the
 * row. Some screen readers announce row headers from their text instead, in which case they
 * may still be repeated; that is harmless.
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
          const markerId = `${taskId}-done`
          const eventDone = isDone(event, done)
          const tips = plantTips(event.plantId)
          return (
            <tr key={key} className={eventDone ? 'event-done' : undefined}>
              <th
                scope="row"
                className="task-cell"
                aria-labelledby={eventDone ? `${taskId} ${markerId}` : taskId}
              >
                <span id={taskId} className="task-name">
                  <strong>{plantName(event.plantId)}</strong>: {EVENT_LABELS[event.kind]}
                </span>
                {eventDone && (
                  <span id={markerId} className="event-done-marker">
                    {' '}
                    Completed
                  </span>
                )}
                {tips !== undefined && (
                  <TaskTips
                    plantId={event.plantId}
                    tips={tips}
                    panelId={`${rowIdPrefix}-tips-${key}`}
                  />
                )}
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
