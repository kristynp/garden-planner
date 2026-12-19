import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  BACKUP_ERRORS,
  backupFileName,
  buildBackup,
  MAX_BACKUP_BYTES,
  parseBackup,
  type BackupData,
} from '../lib/backup'
import {
  backupConflicts,
  hasNoUserData,
  mergeBackup,
  restoreSummary,
  sameConflicts,
  type MergeChoice,
  type MergeConflict,
} from '../lib/backupMerge'
import type { IsoDate } from '../lib/dates'
import type { AppState } from '../lib/storage'
import { downloadFile } from './downloadFile'

/** Delay before re-setting the message, so screen readers see a change every time. */
const ANNOUNCE_DELAY_MS = 100

const RESTORE_CANCELLED = 'Restore cancelled; nothing changed.'

/** Shown above the list when it changed while the question was open. */
const CONFLICTS_CHANGED =
  'Your data changed while this was open, so the list has been updated.'

type Props = {
  state: AppState
  today: IsoDate
  /** Applies a restore to the latest state (see mergeBackup). */
  onRestore: (update: (state: AppState) => AppState) => void
}

type Message = { text: string; isError: boolean }

/** A restore waiting for the user to choose how to settle conflicts. */
type PendingRestore = {
  data: BackupData
  conflicts: MergeConflict[]
  /** Set when the conflicts changed while the question was open. */
  changed: boolean
}

/**
 * The Setup page's "Back up and restore" card: download everything as a JSON file, and
 * restore from one (a full backup or an older notes-only one) by merging it into what's
 * here (see lib/backupMerge). When the backup and this browser disagree on something, one
 * question lists every conflict and the user chooses for all of them at once; nothing
 * changes until then. Conflicts are checked again on the answer, against the data as it is
 * then, so text typed meanwhile is never replaced without asking.
 */
export function BackupRestore({ state, today, onRestore }: Props) {
  const [message, setMessage] = useState<Message | undefined>(undefined)
  const [pending, setPending] = useState<PendingRestore | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)
  const questionRef = useRef<HTMLDivElement>(null)
  // Counts file choices, so a slow read from an earlier choice can't overwrite a later one.
  const attempt = useRef(0)
  // The latest state, for merges planned after an await or while the question is open.
  const latest = useRef(state)
  // Set when the question should take focus after the next render.
  const focusQuestion = useRef(false)

  useEffect(() => {
    latest.current = state
  }, [state])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (!focusQuestion.current) return
    focusQuestion.current = false
    questionRef.current?.focus()
  })

  /** Clears the message, then sets it, so a repeat of the same text is announced again. */
  function announce(text: string, isError = false) {
    clearMessage()
    timer.current = setTimeout(() => setMessage({ text, isError }), ANNOUNCE_DELAY_MS)
  }

  function clearMessage() {
    clearTimeout(timer.current)
    setMessage(undefined)
  }

  /**
   * Merges the backup in and announces what changed. `asked` is false when conflicts were
   * settled without a question (a new browser), so the summary doesn't mention them.
   */
  function apply(data: BackupData, choice: MergeChoice, asked = true) {
    const result = mergeBackup(latest.current, data, choice)
    onRestore((s) => mergeBackup(s, data, choice).state)
    announce(restoreSummary(asked ? result : { ...result, conflicts: [] }, choice))
  }

  function handleDownload() {
    downloadFile(buildBackup(state, today), backupFileName(today), 'application/json;charset=utf-8')
    announce('Backup downloaded.')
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

    const parsed = parseBackup(text)
    if (!parsed.ok) {
      announce(parsed.error, true)
      return
    }
    // Nothing entered here yet (a new browser): the backup's values win without asking,
    // since this side's are only defaults the user never chose.
    if (hasNoUserData(latest.current)) {
      apply(parsed.data, 'backup', false)
      return
    }
    const conflicts = backupConflicts(latest.current, parsed.data)
    if (conflicts.length === 0) {
      apply(parsed.data, 'mine')
      return
    }
    // Nothing changes until the user chooses, not even what doesn't conflict.
    focusQuestion.current = true
    setPending({ data: parsed.data, conflicts, changed: false })
  }

  function handleChoice(choice: MergeChoice) {
    if (!pending) return
    // Check again: the user may have changed something since the question opened. If the
    // conflicts are different now, show the new list instead of settling ones the user
    // wasn't told about.
    const conflicts = backupConflicts(latest.current, pending.data)
    // Only which items conflict is compared, not their values: an item already listed is
    // settled as the user was told, even if its text here changed since. Deliberate, so
    // typing into a listed field doesn't make the question reappear.
    if (conflicts.length > 0 && !sameConflicts(pending.conflicts, conflicts)) {
      focusQuestion.current = true
      setPending({ data: pending.data, conflicts, changed: true })
      return
    }
    apply(pending.data, choice)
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
    <section className="card backup-card" aria-labelledby="backup-heading">
      <h3 id="backup-heading">Back up and restore</h3>
      <p className="hint">
        Everything you enter is stored only in this browser. A backup file holds all of it:
        frost dates, plants, done tasks, fertilizing settings, notes, and your hydroponic units
        and plants. Use one to move to another browser or computer. Files stay on your device;
        nothing is uploaded.
      </p>
      <button type="button" className="backup-download" onClick={handleDownload}>
        Download backup
      </button>

      <div className="note-field restore-field">
        <label htmlFor="restore-file">Restore from a backup file</label>
        <input
          ref={inputRef}
          id="restore-file"
          type="file"
          accept=".json,application/json"
          aria-describedby={describedBy}
          onChange={(e) => void handleFileChange(e)}
        />
        <p id="restore-hint" className="hint">
          The backup is added to what’s here; nothing is removed. Where both have something
          different, you’ll be asked which to keep. Older notes-only backups work too.
        </p>
      </div>

      {pending && (
        <div className="restore-confirm">
          <div
            ref={questionRef}
            tabIndex={-1}
            role="group"
            aria-labelledby="restore-question-heading"
            className="restore-question"
          >
            <p id="restore-question-heading" className="restore-confirm-message">
              {pending.changed && `${CONFLICTS_CHANGED} `}
              The backup differs from what’s here for:
            </p>
            <ul className="restore-conflicts">
              {pending.conflicts.map((conflict) => (
                <li key={conflict.key}>{conflict.text}</li>
              ))}
            </ul>
            <p className="restore-confirm-note">
              Everything else in the backup is added either way.
            </p>
          </div>
          <div className="button-row">
            <button type="button" onClick={() => handleChoice('backup')}>
              Use the backup’s
            </button>
            <button type="button" onClick={() => handleChoice('mine')}>
              Keep mine
            </button>
            <button type="button" onClick={handleCancel}>
              Cancel
            </button>
          </div>
        </div>
      )}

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
