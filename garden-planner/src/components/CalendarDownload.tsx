import { useEffect, useRef, useState } from 'react'
import { buildIcs, icsFileName } from '../lib/ics'
import { PLANTS } from '../lib/plants'
import type { ScheduleEvent } from '../lib/schedule'
import { taskKey } from '../lib/tasks'
import { downloadFile } from './downloadFile'

const PLANTS_BY_ID = new Map(PLANTS.map((p) => [p.id, p]))

/** Delay before re-setting the message, so screen readers see a change on every download. */
const ANNOUNCE_DELAY_MS = 100

type Props = {
  /** Non-empty; the parent omits this component when there are no events. */
  events: readonly ScheduleEvent[]
}

function eventsKey(events: readonly ScheduleEvent[]): string {
  return events.map((e) => `${taskKey(e)}/${e.start}/${e.end}`).join('|')
}

/** Button to download the schedule as an .ics file, with import help. */
export function CalendarDownload({ events }: Props) {
  const [announcement, setAnnouncement] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // When the schedule changes, the earlier download is out of date: clear the message.
  // (State adjusted during render, as in Calendar.tsx.)
  const currentKey = eventsKey(events)
  const [seenKey, setSeenKey] = useState(currentKey)
  if (seenKey !== currentKey) {
    setSeenKey(currentKey)
    setAnnouncement('')
  }

  // A message still pending from before the change would describe the old schedule: cancel it.
  useEffect(() => clearTimeout(timer.current), [currentKey])
  useEffect(() => () => clearTimeout(timer.current), [])

  function handleDownload() {
    const ics = buildIcs(events, PLANTS_BY_ID, { now: new Date() })
    downloadFile(ics, icsFileName(events), 'text/calendar;charset=utf-8')
    // Clear first, then set, so a repeat download changes the text and is announced again.
    setAnnouncement('')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAnnouncement('Calendar file downloaded'), ANNOUNCE_DELAY_MS)
  }

  return (
    <div className="calendar-download">
      <button type="button" aria-describedby="ics-hint" onClick={handleDownload}>
        Download calendar file (.ics)
      </button>
      <p id="ics-hint" className="hint">
        Adds each task to your calendar app, with a reminder at 9:30 on the day each task’s
        window opens.
      </p>
      {/* Not role="status": the schedule summary already owns that role. */}
      <p aria-live="polite" className="download-status" data-testid="download-status">
        {announcement}
      </p>
      <details className="ics-help">
        <summary>How to import the calendar file</summary>
        <ul>
          <li>
            <strong>Apple Calendar:</strong> open the downloaded file, or choose File &gt; Import.
          </li>
          <li>
            <strong>Google Calendar:</strong> on the web, go to Settings &gt; Import &amp; export
            &gt; Import.
          </li>
          <li>
            Import into a separate calendar, such as “Garden”, so it’s easy to remove or replace
            later.
          </li>
          <li>
            After changing your dates or plants, download again and re-import. Apple Calendar
            updates the events and reminders it already has instead of adding copies, but it never removes
            events. If you see duplicates, or tasks for plants you removed, delete the Garden
            calendar and import the new file.
          </li>
          <li>
            Google Calendar may ignore the file’s 9:30 reminders and use its own default
            notifications, and may not update events when you re-import. There, delete the Garden
            calendar and import the new file.
          </li>
        </ul>
      </details>
    </div>
  )
}
