import { plantName, summarizeAgenda, type Agenda as AgendaData } from '../lib/agenda'
import { EVENT_LABELS, formatDateRange } from '../lib/format'

type Props = { agenda: AgendaData }

export function Agenda({ agenda }: Props) {
  const warnings = agenda.status === 'ready' ? agenda.warnings : []
  const groups = agenda.status === 'ready' ? agenda.groups : []
  return (
    <section className="card" aria-labelledby="agenda-heading">
      <h2 id="agenda-heading">Planting schedule</h2>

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

      {groups.map((group) => (
        // A plain div, not a named section, so each month doesn't become a landmark.
        <div key={group.key} className="month">
          <h3>{group.label}</h3>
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
