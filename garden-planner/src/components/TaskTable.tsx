import wateringCanUrl from '../assets/watering-can.svg'
import { eventTips, plantName } from '../lib/agenda'
import { usePlantCatalog } from './plantCatalogContext'
import { EVENT_LABELS, formatDateRange } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'
import { isDone, taskKey } from '../lib/tasks'
import { PHOTO_SIZE, PlantPhoto } from './PlantPhoto'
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
  /** Show a small photo left of each task (the list view only). */
  showPhotos?: boolean
}

/**
 * The small decorative picture beside a task: its plant's photo, or a watering can for
 * the garden-wide fertilize task. alt="", since the task's name is right beside it.
 */
function TaskPhoto({ event }: { event: ScheduleEvent }) {
  if (event.kind !== 'fertilize') return <PlantPhoto plantId={event.plantId} />
  return (
    <img
      className="plant-photo task-photo-icon"
      src={wateringCanUrl}
      alt=""
      width={PHOTO_SIZE}
      height={PHOTO_SIZE}
      loading="lazy"
      decoding="async"
    />
  )
}

/**
 * Tasks as a table: Task, Dates and Done columns. Each Done checkbox is named by its
 * column header plus its row's task ("Done Tomato: Start seeds indoors"), so the visible
 * header is the label and every name is unique. Done tasks only appear in tables under a
 * "Completed" heading, so a done row is just struck through; it doesn't repeat the word.
 *
 * A task still to do with tips (its plant's growing tips, or a fertilize task's feeding
 * tips) gets a "Tips" toggle in its task cell, which shows the tips under the task. Done
 * tasks don't need tips, so they get no toggle. The row header is named by the task only,
 * via aria-labelledby, so the toggle and tips should not be read again with every cell of
 * the row. Some screen readers
 * announce row headers from their text instead, in which case they may still be repeated;
 * that is harmless.
 *
 * With showPhotos (the list view), each task cell has a small decorative picture at the
 * left, with the name and Tips toggle in a column beside it. The picture is pinned to the
 * top and the dates and Done box are offset to line up with its middle, so nothing moves
 * when Tips opens.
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
  showPhotos = false,
}: Props) {
  const doneHeaderId = `${tableId}-done-col`
  const catalog = usePlantCatalog()
  return (
    <table
      className={showPhotos ? 'task-table task-table-photos' : 'task-table'}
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
          const tips = eventDone ? undefined : eventTips(event, catalog)
          const label = (
            <>
              <span id={taskId} className="task-name">
                {event.kind === 'fertilize' ? (
                  // Not tied to a plant, so the whole label is the task's name.
                  <strong>{EVENT_LABELS[event.kind]}</strong>
                ) : (
                  <>
                    <strong>{plantName(event.plantId, catalog)}</strong>: {EVENT_LABELS[event.kind]}
                  </>
                )}
              </span>
              {tips !== undefined && (
                <TaskTips
                  subject={event.kind === 'fertilize' ? 'fertilizing' : plantName(event.plantId, catalog)}
                  tips={tips}
                  panelId={`${rowIdPrefix}-tips-${key}`}
                />
              )}
            </>
          )
          return (
            <tr key={key} className={eventDone ? 'event-done' : undefined}>
              <th
                scope="row"
                className="task-cell"
                aria-labelledby={taskId}
              >
                {showPhotos ? (
                  <div className="task-photo-cell">
                    <TaskPhoto event={event} />
                    <div className="task-text">{label}</div>
                  </div>
                ) : (
                  label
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
