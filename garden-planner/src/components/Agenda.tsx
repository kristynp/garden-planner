import { plantName, summarizeAgenda, type Agenda as AgendaData } from '../lib/agenda'
import type { IsoDate } from '../lib/dates'
import { EVENT_LABELS, formatDateRange } from '../lib/format'
import { pageHash } from '../lib/pages'
import type { ViewMode } from '../lib/storage'
import { Calendar } from './Calendar'
import { CalendarDownload } from './CalendarDownload'
import { ViewSwitch } from './ViewSwitch'

type Props = {
  agenda: AgendaData
  view: ViewMode
  onViewChange: (view: ViewMode) => void
  /** The user's local calendar date, for the calendar view. */
  today: IsoDate
}

export function Agenda({ agenda, view, onViewChange, today }: Props) {
  const warnings = agenda.status === 'ready' ? agenda.warnings : []
  const groups = agenda.status === 'ready' ? agenda.groups : []
  const events = groups.flatMap((g) => g.events)
  return (
    <section className="card" aria-labelledby="agenda-heading">
      <h3 id="agenda-heading">Planting schedule</h3>
      <ViewSwitch view={view} onChange={onViewChange} />

      {/* Always rendered, so screen readers announce changes politely as the user types.
          Holds only the summary and warnings, not the whole agenda. */}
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

      {/* Outside the live region, so only the message is announced. Missing inputs, an
          invalid buffer and unusable dates are all fixed on the Setup page. */}
      {agenda.status !== 'ready' && (
        <p className="page-link">
          <a href={pageHash('setup')}>Go to Setup</a>
        </p>
      )}

      {events.length > 0 && <CalendarDownload events={events} />}

      {view === 'calendar' && events.length > 0 && <Calendar events={events} today={today} />}

      {view === 'list' &&
        groups.map((group) => (
          // A plain div, not a named section, so each month doesn't become a landmark.
          <div key={group.key} className="month">
            <h4>{group.label}</h4>
            <ul className="events">
              {group.events.map((event) => (
                <li key={`${event.plantId}-${event.kind}`} className="event">
                  <strong className="event-plant">{plantName(event.plantId)}</strong>{' '}
                  <span className="event-step">{EVENT_LABELS[event.kind]}</span>{' '}
                  <span className="event-dates">{formatDateRange(event.start, event.end)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  )
}
