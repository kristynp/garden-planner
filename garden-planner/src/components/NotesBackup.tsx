import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { IsoDate } from '../lib/dates'
import { pruneNotes, type Notes } from '../lib/notes'
import {
  BACKUP_ERRORS,
  buildNotesBackup,
  conflictMessage,
  conflictsChangedMessage,
  MAX_BACKUP_BYTES,
  NO_NOTES_IN_BACKUP,
  notesBackupFileName,
  parseNotesBackup,
  planRestore,
  replaceButtonLabel,
  RESTORE_CANCELLED,
  restoredMessage,
  sameConflicts,
  type RestorePlan,
} from '../lib/notesBackup'
import { downloadFile } from './downloadFile'

/** Delay before re-setting the message, so screen readers see a change every time. */
const ANNOUNCE_DELAY_MS = 100

type Props = {
  notes: Notes
  today: IsoDate
  /** Swaps each of `years` in the saved notes, whole, for the backup's notes. */
  onRestore: (backup: Notes, years: string[]) => void
}

type Message = { text: string; isError: boolean }

/** A restore waiting for the user to confirm replacing years that already have notes. */
type PendingRestore = {
  backup: Notes
  plan: RestorePlan
  /** Set when the user's notes changed while the confirmation was open (see handleReplace). */
  changed?: string
}

/** The Notes page's Backup card: download notes as a JSON file, and restore from one. */
export function NotesBackup({ notes, today, onRestore }: Props) {
  const [message, setMessage] = useState<Message | undefined>(undefined)
  const [pending, setPending] = useState<PendingRestore | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLParagraphElement>(null)
  // Counts file choices, so a slow read from an earlier choice can't overwrite a later one.
  const attempt = useRef(0)
  // The latest notes, for plans made after an await or while the confirmation is open: the
  // user can keep typing meanwhile, and a plan from older notes could overwrite that text.
  const latestNotes = useRef(notes)
  const hasNotes = Object.keys(pruneNotes(notes)).length > 0

  useEffect(() => {
    latestNotes.current = notes
  }, [notes])
  useEffect(() => () => clearTimeout(timer.current), [])

  function planAgainstLatest(backup: Notes): RestorePlan {
    return planRestore(latestNotes.current, backup)
  }

  // Move focus to the confirmation's message when it appears, so it's read out.
  useEffect(() => {
    if (pending) confirmRef.current?.focus()
  }, [pending])

  /** Clears the message, then sets it, so a repeat of the same text is announced again. */
  function announce(text: string, isError = false) {
    clearMessage()
    timer.current = setTimeout(() => setMessage({ text, isError }), ANNOUNCE_DELAY_MS)
  }

  function clearMessage() {
    clearTimeout(timer.current)
    setMessage(undefined)
  }

  function handleDownload() {
    downloadFile(
      buildNotesBackup(notes, today),
      notesBackupFileName(today),
      'application/json;charset=utf-8',
    )
    announce('Notes backup downloaded')
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    // Reset now that we have the file, so choosing the same file again fires change.
    input.value = ''
    if (!file) return
    const thisAttempt = ++attempt.current
    setPending(undefined)
    clearMessage()

    if (file.size > MAX_BACKUP_BYTES) {
      announce(BACKUP_ERRORS.tooLarge, true)
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      if (thisAttempt === attempt.current) announce(BACKUP_ERRORS.unreadable, true)
      return
    }
    if (thisAttempt !== attempt.current) return

    const parsed = parseNotesBackup(text)
    if (!parsed.ok) {
      announce(parsed.error, true)
      return
    }
    const plan = planAgainstLatest(parsed.notes)
    if (plan.newYears.length === 0 && plan.conflictYears.length === 0) {
      announce(NO_NOTES_IN_BACKUP)
    } else if (plan.conflictYears.length > 0) {
      // Nothing changes until the user chooses, not even the new years.
      setPending({ backup: parsed.notes, plan })
    } else {
      onRestore(parsed.notes, plan.newYears)
      announce(restoredMessage(plan.newYears))
    }
  }

  function handleReplace() {
    if (!pending) return
    // Re-plan: the user may have typed into a year (or emptied one) since the panel opened.
    // If that changed which years would be replaced, ask again instead of replacing years
    // the user wasn't told about. With no conflicts left, nothing here would be overwritten.
    const plan = planAgainstLatest(pending.backup)
    if (plan.conflictYears.length > 0 && !sameConflicts(pending.plan, plan)) {
      setPending({
        backup: pending.backup,
        plan,
        changed: conflictsChangedMessage(pending.plan, plan),
      })
      return
    }
    const years = [...plan.newYears, ...plan.conflictYears].sort()
    onRestore(pending.backup, years)
    setPending(undefined)
    announce(restoredMessage(years))
    inputRef.current?.focus()
  }

  function handleCancel() {
    setPending(undefined)
    announce(RESTORE_CANCELLED)
    inputRef.current?.focus()
  }

  // The message describes the input only while it is an error.
  const describedBy = message?.isError ? 'restore-hint backup-message' : 'restore-hint'

  return (
    <section className="card notes-backup" aria-labelledby="backup-heading">
      <h3 id="backup-heading">Back up and restore</h3>
      <p className="hint">
        Notes are stored only in this browser, so clearing browsing data or switching computers
        loses them. Download a backup now and then. Backup files stay on your device; nothing is
        uploaded.
      </p>
      {hasNotes ? (
        <button type="button" className="backup-download" onClick={handleDownload}>
          Download notes backup
        </button>
      ) : (
        <p>You have no notes yet, so there’s nothing to back up.</p>
      )}

      <div className="note-field restore-field">
        <label htmlFor="restore-file">Restore notes from a backup file</label>
        <input
          ref={inputRef}
          id="restore-file"
          type="file"
          accept=".json,application/json"
          aria-describedby={describedBy}
          onChange={(e) => void handleFileChange(e)}
        />
        <p id="restore-hint" className="hint">
          Years you don’t have notes for are added. A year you already have notes for is
          replaced whole, not merged, and you’ll be asked first.
        </p>
      </div>

      {pending && (
        <div className="restore-confirm">
          <p ref={confirmRef} tabIndex={-1} className="restore-confirm-message">
            {pending.changed && `${pending.changed} `}
            {conflictMessage(pending.plan)}
          </p>
          <div className="button-row">
            <button type="button" onClick={handleReplace}>
              {replaceButtonLabel(pending.plan)}
            </button>
            <button type="button" onClick={handleCancel}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Not role="status": the save error above already owns that role on this page. */}
      <p
        id="backup-message"
        aria-live="polite"
        className={message?.isError ? 'backup-message backup-error' : 'backup-message'}
        data-testid="backup-message"
      >
        {message?.text}
      </p>
    </section>
  )
}
