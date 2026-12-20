import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  FROST_ANCHOR_LABELS,
  FROST_ANCHORS,
  MAX_CARE_DETAIL_LENGTH,
  MAX_CUSTOM_PERENNIAL_NAME_LENGTH,
  MAX_CUSTOM_PERENNIAL_NOTES_LENGTH,
  newCareTaskFields,
  type CareTaskErrors,
  type CareTaskFields,
  type CustomPerennialErrors,
  type CustomPerennialFields,
  type CustomPerennialResult,
  type CustomPerennialSettings,
} from '../lib/customPerennials'
import { CARE_ACTION_LABELS, CARE_ACTIONS } from '../lib/perennials'

type Props = {
  /** Prefix for the fields' ids, unique on the page. */
  idPrefix: string
  /** The form's heading, e.g. "Add your own perennial" or "Edit Rose". */
  heading: string
  initial: CustomPerennialFields
  /** Visually hidden words after "Save", e.g. the perennial's name. */
  submitHidden: string
  /** Checks the fields (see checkCustomPerennialFields). */
  check: (fields: CustomPerennialFields) => CustomPerennialResult
  onSubmit: (settings: CustomPerennialSettings) => void
  onCancel: () => void
}

type RowField = keyof CareTaskErrors

/** A row's fields in form order, for focusing the first error; weeks focus "Earliest". */
const ROW_FIELDS: readonly RowField[] = ['action', 'weeks', 'everyYears', 'detail']

const ROW_FIELD_INPUT: Record<RowField, string> = {
  action: 'action',
  weeks: 'from',
  everyYears: 'every',
  detail: 'detail',
}

/**
 * The add and edit form for one of the user's own perennials: name, notes and one or more
 * care tasks. Each task row has an action, the frost date it's timed from, the earliest and
 * latest week (text fields, as in CustomPlantForm, so a typed minus is never lost), how
 * often in years (optional: blank is every year) and a short detail (optional). "Add care
 * task" adds a row (up to one per action) and focuses its Action; "Remove" removes a row and
 * focuses the next row's Action, else the previous row's, else "Add care task".
 *
 * Errors work as in CustomPlantForm: text under the field, tied to it with aria-describedby
 * and aria-invalid; each error's container is always there (empty when valid) as a polite
 * live region; on submit, focus moves to the first field with an error. Each row's fields
 * are named by the row's legend and their own label ("Care task 1 Earliest").
 */
export function CustomPerennialForm({
  idPrefix,
  heading,
  initial,
  submitHidden,
  check,
  onSubmit,
  onCancel,
}: Props) {
  const [fields, setFields] = useState<CustomPerennialFields>(initial)
  const [errors, setErrors] = useState<CustomPerennialErrors>({})
  const nameRef = useRef<HTMLInputElement>(null)
  // An element id to focus once the next render is on screen.
  const focusNext = useRef<string | undefined>(undefined)
  const id = (part: string) => `${idPrefix}-${part}`
  const rowId = (key: string, part: string) => id(`${key}-${part}`)
  const weeksHintId = id('weeks-hint')
  const everyHintId = id('every-hint')
  const addTaskId = id('add-task')

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  useEffect(() => {
    const target = focusNext.current
    if (target === undefined) return
    focusNext.current = undefined
    document.getElementById(target)?.focus()
  })

  /** Clears the given errors of the rows `keys` (all rows when undefined). */
  function clearRowErrors(fieldsToClear: readonly RowField[], keys?: readonly string[]) {
    setErrors((e) => {
      if (e.rows === undefined) return e
      const rows: Record<string, CareTaskErrors> = {}
      for (const [key, rowErrors] of Object.entries(e.rows)) {
        const next = { ...rowErrors }
        if (keys === undefined || keys.includes(key)) {
          for (const field of fieldsToClear) delete next[field]
        }
        if (Object.keys(next).length > 0) rows[key] = next
      }
      return { ...e, rows }
    })
  }

  function updateRow(key: string, change: Partial<CareTaskFields>, clears: readonly RowField[]) {
    setFields((f) => ({
      ...f,
      tasks: f.tasks.map((t) => (t.key === key ? { ...t, ...change } : t)),
    }))
    // A repeated action is checked across rows, so changing one clears them all.
    clearRowErrors(clears, clears.includes('action') ? undefined : [key])
  }

  function addTask() {
    const task = newCareTaskFields(fields.tasks)
    setFields((f) => ({ ...f, tasks: [...f.tasks, task] }))
    setErrors((e) => ({ ...e, tasks: undefined }))
    focusNext.current = rowId(task.key, 'action')
  }

  function removeTask(key: string) {
    const index = fields.tasks.findIndex((t) => t.key === key)
    const next = fields.tasks[index + 1] ?? fields.tasks[index - 1]
    setFields((f) => ({ ...f, tasks: f.tasks.filter((t) => t.key !== key) }))
    // Its errors go, and a repeated action may no longer be repeated.
    setErrors((e) => {
      const rows = { ...e.rows }
      delete rows[key]
      return { ...e, rows }
    })
    clearRowErrors(['action'])
    focusNext.current = next === undefined ? addTaskId : rowId(next.key, 'action')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = check(fields)
    if (!result.ok) {
      setErrors(result.errors)
      document.getElementById(firstErrorId(result.errors))?.focus()
      return
    }
    setErrors({})
    onSubmit(result.settings)
  }

  function firstErrorId(found: CustomPerennialErrors): string {
    if (found.name !== undefined) return id('name')
    if (found.tasks !== undefined) return addTaskId
    for (const task of fields.tasks) {
      const rowErrors = found.rows?.[task.key]
      const field = ROW_FIELDS.find((f) => rowErrors?.[f] !== undefined)
      if (field !== undefined) return rowId(task.key, ROW_FIELD_INPUT[field])
    }
    return id('name')
  }

  function errorText(errorId: string, error: string | undefined) {
    return (
      <p
        id={errorId}
        aria-live="polite"
        className={error === undefined ? 'field-error-empty' : 'field-error'}
      >
        {error}
      </p>
    )
  }

  function describedBy(...ids: (string | false)[]): string | undefined {
    const list = ids.filter((x) => x !== false)
    return list.length === 0 ? undefined : list.join(' ')
  }

  function taskRow(task: CareTaskFields, index: number) {
    const rowErrors = errors.rows?.[task.key] ?? {}
    const legendId = rowId(task.key, 'legend')
    const labelledBy = (part: string) => `${legendId} ${rowId(task.key, `${part}-label`)}`
    const errorId = (field: RowField) => rowId(task.key, `${field}-error`)
    const invalid = (field: RowField) => rowErrors[field] !== undefined

    function label(part: string, text: string, optional = false) {
      return (
        <label id={rowId(task.key, `${part}-label`)} htmlFor={rowId(task.key, part)}>
          {text}
          {optional && (
            <>
              {' '}
              <span className="custom-plant-optional">(optional)</span>
            </>
          )}
        </label>
      )
    }

    function weekInput(end: 'from' | 'to', text: string) {
      return (
        <div className="custom-plant-week">
          {label(end, text)}
          <input
            id={rowId(task.key, end)}
            // Text, not number: see CustomPlantForm.
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={task[end]}
            onChange={(e) => updateRow(task.key, { [end]: e.target.value }, ['weeks'])}
            aria-labelledby={labelledBy(end)}
            aria-describedby={describedBy(weeksHintId, invalid('weeks') && errorId('weeks'))}
            aria-invalid={invalid('weeks') || undefined}
          />
        </div>
      )
    }

    return (
      <fieldset key={task.key} className="perennial-task">
        <legend id={legendId} className="custom-plant-timing-name">
          Care task {index + 1}
        </legend>
        <div className="perennial-task-pair">
          <div className="custom-plant-field">
            {label('action', 'Action')}
            <select
              id={rowId(task.key, 'action')}
              value={task.action}
              onChange={(e) => {
                const action = CARE_ACTIONS.find((a) => a === e.target.value)
                if (action !== undefined) updateRow(task.key, { action }, ['action'])
              }}
              aria-labelledby={labelledBy('action')}
              aria-describedby={describedBy(invalid('action') && errorId('action'))}
              aria-invalid={invalid('action') || undefined}
            >
              {CARE_ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {CARE_ACTION_LABELS[action]}
                </option>
              ))}
            </select>
            {errorText(errorId('action'), rowErrors.action)}
          </div>
          <div className="custom-plant-field">
            {label('frost', 'Timed from')}
            <select
              id={rowId(task.key, 'frost')}
              value={task.relativeTo}
              onChange={(e) => {
                const relativeTo = FROST_ANCHORS.find((a) => a === e.target.value)
                if (relativeTo !== undefined) updateRow(task.key, { relativeTo }, [])
              }}
              aria-labelledby={labelledBy('frost')}
            >
              {FROST_ANCHORS.map((anchor) => (
                <option key={anchor} value={anchor}>
                  {FROST_ANCHOR_LABELS[anchor]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="custom-plant-weeks">
          {weekInput('from', 'Earliest')}
          {weekInput('to', 'Latest')}
        </div>
        {errorText(errorId('weeks'), rowErrors.weeks)}
        <div className="perennial-task-pair">
          <div className="custom-plant-field perennial-task-every">
            {label('every', 'Every how many years', true)}
            <input
              id={rowId(task.key, 'every')}
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={task.everyYears}
              onChange={(e) => updateRow(task.key, { everyYears: e.target.value }, ['everyYears'])}
              aria-labelledby={labelledBy('every')}
              aria-describedby={describedBy(
                everyHintId,
                invalid('everyYears') && errorId('everyYears'),
              )}
              aria-invalid={invalid('everyYears') || undefined}
            />
            {errorText(errorId('everyYears'), rowErrors.everyYears)}
          </div>
          <div className="custom-plant-field">
            {label('detail', 'Detail', true)}
            <input
              id={rowId(task.key, 'detail')}
              type="text"
              autoComplete="off"
              maxLength={MAX_CARE_DETAIL_LENGTH}
              value={task.detail}
              onChange={(e) => updateRow(task.key, { detail: e.target.value }, ['detail'])}
              aria-labelledby={labelledBy('detail')}
              aria-describedby={describedBy(invalid('detail') && errorId('detail'))}
              aria-invalid={invalid('detail') || undefined}
            />
            {errorText(errorId('detail'), rowErrors.detail)}
          </div>
        </div>
        <button
          id={rowId(task.key, 'remove')}
          type="button"
          className="custom-plant-action"
          onClick={() => removeTask(task.key)}
        >
          Remove <span className="visually-hidden">care task {index + 1}</span>
        </button>
      </fieldset>
    )
  }

  const nameInvalid = errors.name !== undefined
  return (
    <form
      className="custom-plant-form"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={id('heading')}
    >
      <h4 id={id('heading')}>{heading}</h4>
      <div className="custom-plant-field">
        <label htmlFor={id('name')}>Name</label>
        <input
          ref={nameRef}
          id={id('name')}
          type="text"
          autoComplete="off"
          maxLength={MAX_CUSTOM_PERENNIAL_NAME_LENGTH}
          value={fields.name}
          onChange={(e) => {
            const name = e.target.value
            setFields((f) => ({ ...f, name }))
            setErrors((er) => ({ ...er, name: undefined }))
          }}
          aria-required="true"
          aria-invalid={nameInvalid || undefined}
          aria-describedby={nameInvalid ? id('name-error') : undefined}
        />
        {errorText(id('name-error'), errors.name)}
      </div>
      <fieldset className="custom-plant-timings">
        <legend>Care tasks</legend>
        <p id={weeksHintId} className="hint">
          Weeks from the frost date; minus means before it. For example, −4 to −1 means 4 to 1
          weeks before. Fall tasks show once a first fall frost date is set.
        </p>
        <p id={everyHintId} className="hint">
          Every how many years: leave it blank for a yearly task, or enter a number such as 3,
          or a range such as 3–5.
        </p>
        {fields.tasks.map(taskRow)}
        {errorText(id('tasks-error'), errors.tasks)}
        {fields.tasks.length < CARE_ACTIONS.length && (
          <button
            id={addTaskId}
            type="button"
            className="perennial-add-task"
            onClick={addTask}
            aria-describedby={errors.tasks === undefined ? undefined : id('tasks-error')}
          >
            Add care task
          </button>
        )}
      </fieldset>
      <div className="custom-plant-field">
        <label htmlFor={id('notes')}>
          Notes <span className="custom-plant-optional">(optional)</span>
        </label>
        <textarea
          id={id('notes')}
          rows={3}
          maxLength={MAX_CUSTOM_PERENNIAL_NOTES_LENGTH}
          value={fields.notes}
          onChange={(e) => {
            const notes = e.target.value
            setFields((f) => ({ ...f, notes }))
          }}
        />
      </div>
      <div className="button-row custom-plant-buttons">
        <button type="submit">
          Save <span className="visually-hidden">{submitHidden}</span>
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
