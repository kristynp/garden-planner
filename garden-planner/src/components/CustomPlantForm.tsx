import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  FEEDING_LABELS,
  FEEDING_LEVELS,
  MAX_CUSTOM_PLANT_NAME_LENGTH,
  MAX_CUSTOM_PLANT_NOTES_LENGTH,
  TIMING_FROST,
  TIMING_LABELS,
  TIMINGS,
  type CustomPlantErrors,
  type CustomPlantFields,
  type CustomPlantResult,
  type CustomPlantSettings,
  type Timing,
  type WeekFields,
} from '../lib/customPlants'

type Props = {
  /** Prefix for the fields' ids, unique on the page. */
  idPrefix: string
  /** The form's heading, e.g. "Add your own plant" or "Edit Tomatillo". */
  heading: string
  initial: CustomPlantFields
  /** Visually hidden words after "Save", e.g. the plant's name. */
  submitHidden: string
  /** Checks the fields (see checkCustomPlantFields). */
  check: (fields: CustomPlantFields) => CustomPlantResult
  onSubmit: (settings: CustomPlantSettings) => void
  onCancel: () => void
}

type ErrorKey = keyof CustomPlantErrors

/** Order errors are checked in for focus: the first one in the form gets it. */
const ERROR_ORDER: readonly ErrorKey[] = ['name', 'timings', ...TIMINGS]

const FROST_TEXT = { spring: 'weeks from last spring frost', fall: 'weeks from first fall frost' }

/**
 * The add and edit form for one of the user's own plants: name, feeding, four optional
 * timings (two whole-number week fields each, counted from a frost date) and notes. Like
 * HydroUnitForm: errors are text under their field, tied to it with aria-describedby (and
 * aria-invalid); each error's container is always there (empty when valid) as a polite live
 * region, so an error is read even when focus doesn't move; on submit, focus moves to the
 * first field with an error. A timing's error clears when any timing changes, since they
 * are checked together. The name field gets focus when the form opens.
 *
 * Each week field is named by its timing and its own label ("Start indoors Earliest") and
 * described by the frost it counts from and the minus-means-before hint.
 */
export function CustomPlantForm({
  idPrefix,
  heading,
  initial,
  submitHidden,
  check,
  onSubmit,
  onCancel,
}: Props) {
  const [fields, setFields] = useState<CustomPlantFields>(initial)
  const [errors, setErrors] = useState<CustomPlantErrors>({})
  const nameRef = useRef<HTMLInputElement>(null)
  const id = (part: string) => `${idPrefix}-${part}`
  const hintId = id('weeks-hint')

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  function update(change: Partial<CustomPlantFields>, clears: readonly ErrorKey[]) {
    setFields((f) => ({ ...f, ...change }))
    if (clears.length > 0) {
      setErrors((e) => {
        const next = { ...e }
        for (const key of clears) delete next[key]
        return next
      })
    }
  }

  function updateWeeks(timing: Timing, change: Partial<WeekFields>) {
    update({ [timing]: { ...fields[timing], ...change } }, ['timings', ...TIMINGS])
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = check(fields)
    if (!result.ok) {
      setErrors(result.errors)
      const first = ERROR_ORDER.find((key) => result.errors[key] !== undefined)
      if (first === 'name') nameRef.current?.focus()
      else if (first === 'timings') document.getElementById(id(`${TIMINGS[0]}-from`))?.focus()
      else if (first !== undefined) document.getElementById(id(`${first}-from`))?.focus()
      return
    }
    setErrors({})
    onSubmit(result.settings)
  }

  function errorText(key: ErrorKey) {
    const error = errors[key]
    return (
      <p
        id={id(`${key}-error`)}
        aria-live="polite"
        className={error === undefined ? 'field-error-empty' : 'field-error'}
      >
        {error}
      </p>
    )
  }

  function describedBy(...ids: (string | false)[]): string {
    return ids.filter((x) => x !== false).join(' ')
  }

  function weekInput(timing: Timing, end: 'from' | 'to', label: string) {
    const inputId = id(`${timing}-${end}`)
    const invalid = errors[timing] !== undefined
    return (
      <div className="custom-plant-week">
        <label id={`${inputId}-label`} htmlFor={inputId}>
          {label}
        </label>
        <input
          id={inputId}
          // Text, not number: a number field reports text it can't read (a typographic
          // minus, letters) as empty, so a timing would be dropped without an error. No
          // inputMode="numeric" either: iOS's numeric keypad has no minus key.
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={fields[timing][end]}
          onChange={(e) => updateWeeks(timing, { [end]: e.target.value })}
          aria-labelledby={`${id(`${timing}-name`)} ${inputId}-label`}
          aria-describedby={describedBy(
            id(`${timing}-frost`),
            hintId,
            invalid && id(`${timing}-error`),
            errors.timings !== undefined && id('timings-error'),
          )}
          aria-invalid={invalid || undefined}
        />
      </div>
    )
  }

  const nameInvalid = errors.name !== undefined
  return (
    <form className="custom-plant-form" onSubmit={handleSubmit} noValidate aria-labelledby={id('heading')}>
      <h4 id={id('heading')}>{heading}</h4>
      <div className="custom-plant-field">
        <label htmlFor={id('name')}>Name</label>
        <input
          ref={nameRef}
          id={id('name')}
          type="text"
          autoComplete="off"
          maxLength={MAX_CUSTOM_PLANT_NAME_LENGTH}
          value={fields.name}
          onChange={(e) => update({ name: e.target.value }, ['name'])}
          aria-required="true"
          aria-invalid={nameInvalid || undefined}
          aria-describedby={nameInvalid ? id('name-error') : undefined}
        />
        {errorText('name')}
      </div>
      <div className="custom-plant-field">
        <label htmlFor={id('feeding')}>Feeding</label>
        <select
          id={id('feeding')}
          value={fields.feeding}
          onChange={(e) => {
            const feeding = FEEDING_LEVELS.find((level) => level === e.target.value)
            if (feeding !== undefined) update({ feeding }, [])
          }}
        >
          {FEEDING_LEVELS.map((level) => (
            <option key={level} value={level}>
              {FEEDING_LABELS[level]}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="custom-plant-timings">
        <legend>Timings</legend>
        <p id={hintId} className="hint">
          Weeks from the frost date; minus means before it. For example, −8 to −6 means 8 to 6
          weeks before, and 1 to 2 means 1 to 2 weeks after. Fill in at least one; leave the
          rest blank.
        </p>
        {errorText('timings')}
        {TIMINGS.map((timing) => (
          <fieldset key={timing} className="custom-plant-timing">
            <legend>
              <span id={id(`${timing}-name`)} className="custom-plant-timing-name">
                {TIMING_LABELS[timing]}
              </span>{' '}
              <span id={id(`${timing}-frost`)} className="custom-plant-frost">
                ({FROST_TEXT[TIMING_FROST[timing]]})
              </span>
            </legend>
            <div className="custom-plant-weeks">
              {weekInput(timing, 'from', 'Earliest')}
              {weekInput(timing, 'to', 'Latest')}
            </div>
            {errorText(timing)}
          </fieldset>
        ))}
      </fieldset>
      <div className="custom-plant-field">
        <label htmlFor={id('notes')}>
          Notes <span className="custom-plant-optional">(optional)</span>
        </label>
        <textarea
          id={id('notes')}
          rows={3}
          maxLength={MAX_CUSTOM_PLANT_NOTES_LENGTH}
          value={fields.notes}
          onChange={(e) => update({ notes: e.target.value }, [])}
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
