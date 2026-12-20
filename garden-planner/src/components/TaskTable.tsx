import wateringCanUrl from '../assets/watering-can.svg'
import { eventStep, eventSubject, eventTips } from '../lib/agenda'
import { usePlantCatalog } from './plantCatalogContext'
import { EVENT_LABELS, formatDateRange } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'
import { isDone, taskKey } from '../lib/tasks'
import { PHOTO_SIZE, PlantPhoto } from './PlantPhoto'
import { TaskTips } from './TaskTips'
import { useNarrowScreen } from './useNarrowScreen'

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
 * The small decorative picture beside a task: its plant's or perennial's photo, or a
 * watering can for the garden-wide fertilize task. alt="", since the task's name is right
 * beside it.
 */
function TaskPhoto({ event }: { event: ScheduleEvent }) {
  if (event.kind === 'perennialCare') return <PlantPhoto plantId={event.perennialId} />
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
 * A perennial's care task is tagged "Perennial care" in words after its name (the
 * checkbox's name includes it too), so the tag is never shown by color alone.
 *
 * A task still to do with tips (its plant's growing tips, or a fertilize task's feeding
 * tips) gets a "Tips" toggle in its task cell, which shows the tips under the task. Done
 * tasks don't need tips, so they get no toggle. The row header is named by the task only,
 * via aria-labelledby, so the toggle and tips should not be read again with every cell of
 * the row. Some screen readers
 * announce row headers from their text instead, in which case they may still be repeated;
 * that is harmless.
 *
 * On narrow screens (320px, or 200% zoom) there is no Dates column: each task's dates go on
 * their own line under its name, inside the row header, so the task names get the width
 * and words never break mid-word. The table stays a real two-column table (Task, Done),
 * and the row header and checkbox names include the dates there, so nothing is lost.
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
  const narrow = useNarrowScreen()
  const classes = ['task-table', showPhotos && 'task-table-photos', narrow && 'task-table-narrow']
  return (
    <table
      className={classes.filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      data-task-list={isTaskList ? '' : undefined}
      data-focus-fallback={focusFallbackId}
    >
      <thead>
        <tr>
          <th scope="col" className="task-col">
            Task
          </th>
          {!narrow && (
            <th scope="col" className="dates-col">
              Dates
            </th>
          )}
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
          const subject = eventSubject(event, catalog)
          const dates = formatDateRange(event.start, event.end)
          const label = (
            <>
              <span id={taskId} className="task-name">
                {subject === undefined ? (
                  // Not tied to a plant, so the whole label is the task's name.
                  <strong>{eventStep(event)}</strong>
                ) : (
                  <>
                    <strong>{subject}</strong>: {eventStep(event)}
                  </>
                )}
                {event.kind === 'perennialCare' && (
                  <>
                    <span className="visually-hidden">,</span>{' '}
                    <span className="task-tag">{EVENT_LABELS[event.kind]}</span>
                  </>
                )}
                {narrow && (
                  <>
                    <span className="visually-hidden">,</span>{' '}
                    <span className="task-dates-inline">{dates}</span>
                  </>
                )}
              </span>
              {tips !== undefined && (
                <TaskTips
                  subject={subject ?? 'fertilizing'}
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
              {!narrow && <td className="dates-cell">{dates}</td>}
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
