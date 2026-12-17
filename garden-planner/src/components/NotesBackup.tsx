import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { IsoDate } from '../lib/dates'
import { hasHydroNotes, hydroNotesOf, type HydroponicsState } from '../lib/hydroponics'
import { pruneNotes, type Notes } from '../lib/notes'
import {
  BACKUP_ERRORS,
  buildNotesBackup,
  conflictMessage,
  conflictsChangedMessage,
  hasConflicts,
  isEmptyPlan,
  MAX_BACKUP_BYTES,
  NO_NOTES_IN_BACKUP,
  notesBackupFileName,
  parseNotesBackup,
  planFullRestore,
  replaceButtonLabel,
  RESTORE_CANCELLED,
  restoredItems,
  restoredMessage,
  sameConflicts,
  type BackupContents,
  type RestorePlan,
} from '../lib/notesBackup'
import { downloadFile } from './downloadFile'

/** Delay before re-setting the message, so screen readers see a change every time. */
const ANNOUNCE_DELAY_MS = 100

type Props = {
  notes: Notes
  /** The hydroponics state; its notes and plant list are backed up too (not its slots). */
  hydroponics: HydroponicsState
  today: IsoDate
  /**
   * Swaps each of `years` in the saved notes, whole, for the backup's notes, and when
   * `withHydroponics` is true merges in the backup's hydroponics notes (see
   * restoreHydroNotes).
   */
  onRestore: (backup: BackupContents, years: string[], withHydroponics: boolean) => void
}

type Message = { text: string; isError: boolean }

/** A restore waiting for the user to confirm replacing years that already have notes. */
type PendingRestore = {
  backup: BackupContents
  plan: RestorePlan
  /** Set when the user's notes changed while the confirmation was open (see handleReplace). */
  changed?: string
}

/** The Notes page's Backup card: download notes as a JSON file, and restore from one. */
export function NotesBackup({ notes, hydroponics, today, onRestore }: Props) {
  const [message, setMessage] = useState<Message | undefined>(undefined)
  const [pending, setPending] = useState<PendingRestore | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLParagraphElement>(null)
  // Counts file choices, so a slow read from an earlier choice can't overwrite a later one.
  const attempt = useRef(0)
  // The latest notes, for plans made after an await or while the confirmation is open: the
  // user can keep typing meanwhile, and a plan from older notes could overwrite that text.
  const latest = useRef({ notes, hydroponics })
  const hasNotes =
    Object.keys(pruneNotes(notes)).length > 0 || hasHydroNotes(hydroNotesOf(hydroponics))

  useEffect(() => {
    latest.current = { notes, hydroponics }
  }, [notes, hydroponics])
  useEffect(() => () => clearTimeout(timer.current), [])

  function planAgainstLatest(backup: BackupContents): RestorePlan {
    return planFullRestore(latest.current, backup)
  }

  function restore(backup: BackupContents, plan: RestorePlan) {
    const years = [...plan.newYears, ...plan.conflictYears].sort()
    onRestore(backup, years, plan.hydroponics !== undefined)
    announce(restoredMessage(restoredItems(plan)))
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
      buildNotesBackup(notes, today, hydroNotesOf(hydroponics)),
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
    const backup: BackupContents =
      parsed.hydroponics === undefined
        ? { notes: parsed.notes }
        : { notes: parsed.notes, hydroponics: parsed.hydroponics }
    const plan = planAgainstLatest(backup)
    if (isEmptyPlan(plan)) {
      announce(NO_NOTES_IN_BACKUP)
    } else if (hasConflicts(plan)) {
      // Nothing changes until the user chooses, not even the new years.
      setPending({ backup, plan })
    } else {
      restore(backup, plan)
    }
  }

  function handleReplace() {
    if (!pending) return
    // Re-plan: the user may have typed into a year (or emptied one) since the panel opened.
    // If that changed which years would be replaced, ask again instead of replacing years
    // the user wasn't told about. With no conflicts left, nothing here would be overwritten.
    const plan = planAgainstLatest(pending.backup)
    if (hasConflicts(plan) && !sameConflicts(pending.plan, plan)) {
      setPending({
        backup: pending.backup,
        plan,
        changed: conflictsChangedMessage(pending.plan, plan),
      })
      return
    }
    restore(pending.backup, plan)
    setPending(undefined)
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
        Notes, including your hydroponics notes and plant list, are stored only in this
        browser, so clearing browsing data or switching computers loses them. Download a
        backup now and then. Backup files stay on your device; nothing is uploaded.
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
          replaced whole, not merged, and you’ll be asked first. Hydroponics plants are matched
          by name and none are removed; your units’ slots don’t change.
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
