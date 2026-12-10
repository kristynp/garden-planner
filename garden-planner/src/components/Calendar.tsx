import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  addMonths,
  arrowTarget,
  buildMonthWeeks,
  defaultActiveDate,
  eventMonthRange,
  eventsOnDate,
  firstOfMonth,
  initialMonth,
  isInMonth,
  isMonthInRange,
  monthKey,
  monthOf,
  WEEKDAYS,
  type YearMonth,
} from '../lib/calendar'
import type { IsoDate } from '../lib/dates'
import { formatMonthYear } from '../lib/format'
import type { ScheduleEvent } from '../lib/schedule'
import { summarizeDay, visibleEvents } from '../lib/tasks'
import { CalendarDay } from './CalendarDay'
import { DayDetails } from './DayDetails'
import type { DoneChangeHandler } from './TaskTable'

type Props = {
  /** All events, done or not. The month range comes from these, so checking off a task
      never moves the calendar to another month. */
  events: readonly ScheduleEvent[]
  /** The user's local calendar date, passed in so tests can fix it. */
  today: IsoDate
  done: ReadonlySet<string>
  showCompleted: boolean
  onDoneChange: DoneChangeHandler
  /** Called when the user moves to another month (buttons or arrow keys). */
  onMonthChange?: () => void
}

/** Changes when the first or last month with events changes. */
function rangeKey(events: readonly ScheduleEvent[]): string {
  const range = eventMonthRange(events)
  return range ? `${monthKey(range.first)}/${monthKey(range.last)}` : ''
}

export function Calendar({
  events,
  today,
  done,
  showCompleted,
  onDoneChange,
  onMonthChange,
}: Props) {
  // Chips, counts and the default tab stop use the shown events (done ones only when
  // Show completed is on). The month range always uses all events.
  const shownEvents = visibleEvents(events, done, showCompleted)
  const [month, setMonth] = useState<YearMonth>(() => initialMonth(events, today))
  // The one day in the tab order (roving tabindex); always inside the shown month.
  const [activeDate, setActiveDate] = useState<IsoDate>(() =>
    defaultActiveDate(initialMonth(events, today), shownEvents, today),
  )
  const [selectedDate, setSelectedDate] = useState<IsoDate | undefined>(undefined)
  // Announced when a day is chosen; fixed at that moment, so checking off a task in the
  // day's details doesn't announce it again (the done bar announces the change).
  const [dayAnnouncement, setDayAnnouncement] = useState('')
  // Announced after the Previous/Next buttons change the month, since focus stays on the
  // button. Arrow-key month changes don't need it: the newly focused day names its month.
  const [monthAnnouncement, setMonthAnnouncement] = useState('')
  const tableRef = useRef<HTMLTableElement>(null)
  const focusPending = useRef(false)

  // When the schedule's month range changes (new frost dates or plants) and the shown
  // month is no longer inside it, jump to the new initial month instead of sitting on an
  // unrelated one. (State adjusted during render, as React recommends over an effect.)
  const currentRange = rangeKey(events)
  const [seenRange, setSeenRange] = useState(currentRange)
  if (seenRange !== currentRange) {
    setSeenRange(currentRange)
    if (!isMonthInRange(month, events)) {
      const start = initialMonth(events, today)
      setMonth(start)
      setActiveDate(defaultActiveDate(start, shownEvents, today))
      // Clear it, so the next button press always changes the text and is announced.
      setMonthAnnouncement('')
    }
  }

  // After an arrow key, move focus to the new active day once it is rendered
  // (it may be in a month that was just switched in). A layout effect runs before paint,
  // so focus never rests on <body> for a frame when the old month's button unmounts.
  useLayoutEffect(() => {
    if (!focusPending.current) return
    focusPending.current = false
    tableRef.current?.querySelector<HTMLButtonElement>(`[data-date="${activeDate}"]`)?.focus()
  }, [activeDate, month])

  function showMonth(next: YearMonth) {
    setMonth(next)
    setActiveDate(defaultActiveDate(next, shownEvents, today))
    setMonthAnnouncement(`Showing ${formatMonthYear(firstOfMonth(next))}`)
    onMonthChange?.()
  }

  function handleSelect(date: IsoDate) {
    setActiveDate(date)
    setSelectedDate(date)
    setDayAnnouncement(summarizeDay(date, eventsOnDate(events, date), done))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, date: IsoDate) {
    const target = arrowTarget(date, event.key)
    if (target === undefined) return
    event.preventDefault()
    if (!isInMonth(target, month)) {
      setMonth(monthOf(target))
      // Not announced (focus lands on a day that names its month), but cleared, so the
      // next button press always changes the text and is announced.
      setMonthAnnouncement('')
      onMonthChange?.()
    }
    setActiveDate(target)
    focusPending.current = true
  }

  const previous = addMonths(month, -1)
  const next = addMonths(month, 1)
  const label = formatMonthYear(firstOfMonth(month))

  return (
    <div className="calendar">
      <div className="button-row calendar-nav">
        {/* The name adds the target month; it starts with the visible text (label in name). */}
        <button
          type="button"
          aria-label={`Previous month (${formatMonthYear(firstOfMonth(previous))})`}
          onClick={() => showMonth(previous)}
        >
          <span aria-hidden="true">‹ </span>Previous month
        </button>
        <button
          type="button"
          aria-label={`Next month (${formatMonthYear(firstOfMonth(next))})`}
          onClick={() => showMonth(next)}
        >
          Next month<span aria-hidden="true"> ›</span>
        </button>
      </div>

      {/* Always rendered, so the text change is announced. aria-live without role="status"
          keeps the schedule summary the card's only status role. */}
      <p className="visually-hidden" aria-live="polite">
        {monthAnnouncement}
      </p>

      <table ref={tableRef} className="month-grid">
        <caption>{label}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th key={weekday.full} scope="col">
                <span aria-hidden="true">{weekday.short}</span>
                <span className="visually-hidden">{weekday.full}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buildMonthWeeks(month).map((week) => (
            <tr key={week.find((d) => d !== null) ?? ''}>
              {week.map((date, i) =>
                date === null ? (
                  <td key={`empty-${i}`} className="day-empty" />
                ) : (
                  <CalendarDay
                    key={date}
                    date={date}
                    events={eventsOnDate(shownEvents, date)}
                    done={done}
                    isToday={date === today}
                    isActive={date === activeDate}
                    isSelected={date === selectedDate}
                    onSelect={handleSelect}
                    onKeyDown={handleKeyDown}
                  />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <DayDetails
        date={selectedDate}
        events={selectedDate === undefined ? [] : eventsOnDate(events, selectedDate)}
        done={done}
        showCompleted={showCompleted}
        onDoneChange={onDoneChange}
        announcement={dayAnnouncement}
      />
    </div>
  )
}
