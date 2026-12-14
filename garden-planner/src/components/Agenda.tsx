import { useRef } from 'react'
import { summarizeAgenda, type Agenda as AgendaData } from '../lib/agenda'
import type { IsoDate } from '../lib/dates'
import { pageHash } from '../lib/pages'
import type { ViewMode } from '../lib/storage'
import { isDone, splitByDone, summarizeProgress } from '../lib/tasks'
import { Calendar } from './Calendar'
import { CalendarDownload } from './CalendarDownload'
import { DoneBar } from './DoneBar'
import { TaskTable } from './TaskTable'
import { useDoneFeedback } from './useDoneFeedback'
import { ViewSwitch } from './ViewSwitch'
import { WeekView } from './WeekView'

type Props = {
  agenda: AgendaData
  view: ViewMode
  onViewChange: (view: ViewMode) => void
  /** The user's local calendar date, for the week and month views. */
  today: IsoDate
  /** Keys of tasks marked done. */
  done: readonly string[]
  onDoneChange: (key: string, done: boolean) => void
  showCompleted: boolean
  onShowCompletedChange: (show: boolean) => void
}

export function Agenda({
  agenda,
  view,
  onViewChange,
  today,
  done,
  onDoneChange,
  showCompleted,
  onShowCompletedChange,
}: Props) {
  const warnings = agenda.status === 'ready' ? agenda.warnings : []
  const groups = agenda.status === 'ready' ? agenda.groups : []
  const events = groups.flatMap((g) => g.events)
  const doneSet = new Set(done)
  const split = splitByDone(events, doneSet)
  // Month groups only ever hold tasks still to do; done ones go to Completed at the end.
  const todoGroups = groups
    .map((g) => ({ ...g, events: g.events.filter((e) => !isDone(e, doneSet)) }))
    .filter((g) => g.events.length > 0)
  // Every task is done and hidden: say so instead of showing an empty list or grid.
  const allHidden = events.length > 0 && split.todo.length === 0 && !showCompleted
  const progress = summarizeProgress(events.length, split.done.length)

  const sectionRef = useRef<HTMLElement>(null)
  const showCompletedRef = useRef<HTMLInputElement>(null)
  const feedback = useDoneFeedback({
    rootRef: sectionRef,
    lastResortRef: showCompletedRef,
    onDoneChange,
  })

  const showCompletedControl = events.length > 0 && (
    <div className="show-completed">
      <input
        ref={showCompletedRef}
        id="show-completed"
        type="checkbox"
        checked={showCompleted}
        onChange={(e) => {
          feedback.dismiss()
          onShowCompletedChange(e.currentTarget.checked)
        }}
      />
      <label htmlFor="show-completed">Show completed</label>
    </div>
  )

  return (
    <section
      ref={sectionRef}
      className="card"
      aria-labelledby="agenda-heading"
      onFocus={feedback.trackFocus}
    >
      <h3 id="agenda-heading">Plant schedule</h3>
      <ViewSwitch
        view={view}
        onChange={(next) => {
          feedback.dismiss()
          onViewChange(next)
        }}
      />

      {/* Always rendered, so screen readers announce changes politely as the user types.
          Holds only the summary and warnings, not the whole agenda or done counts. */}
      <div role="status" aria-live="polite" className="agenda-status">
        <p className={agenda.status === 'ready' ? 'summary' : 'empty'}>{summarizeAgenda(agenda)}</p>
        {warnings.length > 0 && (
          <ul className="warnings" aria-label="Warnings">
            {warnings.map((warning) => (
              <li key={warning}>
                <strong>Warning:</strong> {warning}
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* Outside the live region: done changes are announced once, by the done bar. */}
      {progress !== undefined && <p className="progress">{progress}</p>}

      {/* Outside the live region, so only the message is announced. Missing inputs and
          unusable dates are both fixed on the Setup page. */}
      {agenda.status !== 'ready' && (
        <p className="page-link">
          <a href={pageHash('setup')}>Go to Setup</a>
        </p>
      )}

      {split.todo.length > 0 && <CalendarDownload events={split.todo} />}
      {events.length > 0 && split.todo.length === 0 && (
        <p className="hint">Every task is done, so there is no calendar file to download.</p>
      )}

      {allHidden && (
        <p className="all-done">
          Nothing left to do. Turn on Show completed below to see your done tasks.
        </p>
      )}

      {/* Kept mounted (just hidden) while every task is hidden, so Undo returns to the same
          month and day. The week view does the same (see below). */}
      {view === 'month' && events.length > 0 && (
        <div hidden={allHidden}>
          <Calendar
            events={events}
            today={today}
            done={doneSet}
            showCompleted={showCompleted}
            onDoneChange={feedback.handleDoneChange}
            onMonthChange={feedback.dismiss}
          />
        </div>
      )}

      {/* One focus list across all months, so checking off a month's last task moves
          focus on to the next month. */}
      {view === 'list' && todoGroups.length > 0 && (
        <div data-task-list="">
          {todoGroups.map((group) => (
            // A plain div, not a named section, so each month doesn't become a landmark.
            <div key={group.key} className="month">
              <h4 id={`month-${group.key}`}>{group.label}</h4>
              <TaskTable
                tableId={`list-${group.key}`}
                rowIdPrefix="list"
                labelledBy={`month-${group.key}`}
                events={group.events}
                done={doneSet}
                onDoneChange={feedback.handleDoneChange}
                showPhotos
              />
            </div>
          ))}
        </div>
      )}

      {view === 'week' && events.length > 0 ? (
        // The week view places the checkbox between its tasks and its Completed section.
        <WeekView
          events={events}
          today={today}
          done={doneSet}
          showCompleted={showCompleted}
          onDoneChange={feedback.handleDoneChange}
          onWeekChange={feedback.dismiss}
          hidden={allHidden}
        >
          {showCompletedControl}
        </WeekView>
      ) : (
        showCompletedControl
      )}

      {view === 'list' && showCompleted && split.done.length > 0 && (
        <div className="completed">
          <h4 id="completed-heading">Completed</h4>
          <TaskTable
            tableId="list-completed"
            rowIdPrefix="list"
            labelledBy="completed-heading"
            events={split.done}
            done={doneSet}
            onDoneChange={feedback.handleDoneChange}
            isTaskList
            showPhotos
          />
        </div>
      )}

      <DoneBar
        message={feedback.message}
        undoEvent={feedback.undoEvent}
        onUndo={feedback.undo}
        onClose={feedback.close}
      />
    </section>
  )
}
